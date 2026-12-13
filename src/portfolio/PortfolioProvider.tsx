/**
 * Kontekst portfeli zalogowanego konta. Wczytuje portfele z bazy, łączy
 * pozycje z notowaniami w {@link Portfolio} i odświeża dane: przy zmianie
 * notowań, co 2 minuty i po powrocie aplikacji na pierwszy plan. Przy
 * pierwszym wczytaniu konta realizuje zlecenia oczekujące, po każdym
 * wczytaniu zapisuje dzienne snapshoty portfeli, a co najmniej co minutę
 * sprawdza pozycje z dźwignią i likwiduje te, których cena dotknęła ceny
 * likwidacji (na podstawie historii świec).
 *
 * @module src/portfolio/PortfolioProvider
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import {
  getStockCandles,
  getStockQuotesBatch,
  subscribeQuoteDetails,
  type StockQuoteDetails,
} from "../api/marketService";
import { getBondAccruedUnitValue, getTreasuryBond } from "../bonds";
import { convertCurrency, currencySymbol } from "../currency";
import {
  createDailySnapshots,
  createTransaction,
  getCategories,
  getPositions,
  getTransactions,
  getWallets,
  type AssetCategory,
  type Position,
  type Transaction,
  type Wallet,
} from "../database/database";
import { processDueStockDividends } from "../database/dividends";
import { getPendingOrders, processPendingOrders } from "../database/orders";
import { MARKET_INSTRUMENT_INFO } from "../instrumentCategories";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";
import { useTheme } from "../theme";
import { calculateFinancingCost, getFinancingRate } from "../trading/financing";
import { getPositionEquity } from "../trading/leverage";
import {
  findLiquidationFill,
  getLiquidationCandleDays,
  getLiquidationCandleDurationMs,
  getLiquidationCandleInterval,
} from "../trading/liquidationHistory";
import { buildActivePurchaseHistory } from "./openPositionHistory";
import { getPillarOption, resolvePillarKey } from "./pillars";
import type {
  PendingOrderItem,
  Portfolio,
  PortfolioAssetItem,
  PortfolioCategory,
  TransactionHistoryItem,
} from "./types";

/** Wartość kontekstu zwracana przez {@link usePortfolios}. */
type PortfolioContextValue = {
  /** Wszystkie portfele konta. */
  portfolios: Portfolio[];
  /** Wybrany portfel (domyślnie pierwszy). */
  activePortfolio: Portfolio | null;
  /** Identyfikator wybranego portfela. */
  activeWalletId: number | null;
  /** Zmienia wybrany portfel. */
  setActiveWalletId: (walletId: number) => void;
  /** Czy trwa wczytywanie pierwszoplanowe. */
  loading: boolean;
  /** Wczytuje portfele ponownie i zwraca nowy stan. */
  reload: () => Promise<Portfolio[]>;
};

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

/** Klucz notowania w mapie: `symbol_giełda`. */
const quoteKey = (symbol: string, exchange?: string | null) =>
  `${symbol}_${exchange || ""}`;

/** Data `YYYY-MM-DD` (UTC) z czasu w ms. */
const dateOnly = (timestamp: number) =>
  new Date(timestamp).toISOString().slice(0, 10);

/**
 * Historia transakcji jednego typu dla symbolu, od najstarszej.
 *
 * @param transactions Transakcje portfela.
 * @param symbol Symbol instrumentu.
 * @param type Kupno albo sprzedaż.
 * @returns Wpisy historii.
 */
function buildHistory(
  transactions: Transaction[],
  symbol: string,
  type: "BUY" | "SELL",
): TransactionHistoryItem[] {
  return transactions
    .filter(
      (transaction) =>
        transaction.symbol === symbol && transaction.type === type,
    )
    .sort((a, b) => a.created_at - b.created_at)
    .map((transaction) => ({
      id: String(transaction.id),
      date: dateOnly(transaction.created_at),
      type,
      quantity: transaction.quantity,
      price: transaction.price,
      total: transaction.quantity * transaction.price,
      financingCost: transaction.financing_cost ?? 0,
    }));
}

/**
 * Buduje kategorię portfela: grupuje otwarte loty po symbolu, liczy średnią
 * cenę, dźwignię, depozyt, koszt finansowania, cenę likwidacji i zysk, a
 * potem sumy kategorii w walucie portfela.
 *
 * @param category Wiersz kategorii.
 * @param positions Wszystkie pozycje portfela.
 * @param transactions Wszystkie transakcje portfela.
 * @param quotes Notowania według {@link quoteKey}.
 * @param walletCurrency Waluta portfela.
 * @param rates Kursy walut.
 * @returns Kategoria z pozycjami.
 */
function buildCategory(
  category: AssetCategory,
  positions: Position[],
  transactions: Transaction[],
  quotes: Record<string, StockQuoteDetails | null>,
  walletCurrency: string,
  rates: Record<string, number>,
): PortfolioCategory {
  const kind = resolvePillarKey(category.kind, category.name);
  const pillar = getPillarOption(kind);
  const info = MARKET_INSTRUMENT_INFO[kind];

  const positionsBySymbol = new Map<string, Position[]>();
  for (const position of positions) {
    if (position.category_id !== category.id) continue;
    if (position.remaining_quantity <= 0) continue;
    const list = positionsBySymbol.get(position.symbol) ?? [];
    list.push(position);
    positionsBySymbol.set(position.symbol, list);
  }

  const items: PortfolioAssetItem[] = [];

  for (const [symbol, lots] of positionsBySymbol) {
    const quantity = lots.reduce((sum, lot) => sum + lot.remaining_quantity, 0);
    if (quantity <= 0) continue;

    const totalCost = lots.reduce(
      (sum, lot) => sum + lot.remaining_quantity * lot.buy_price,
      0,
    );
    const averageBuyPrice = totalCost / quantity;
    const exchange = lots.find((lot) => lot.exchange)?.exchange ?? "";
    const quote = quotes[quoteKey(symbol, exchange)];
    const instrumentCurrency =
      lots.find((lot) => lot.currency)?.currency ??
      quote?.currency ??
      walletCurrency;
    const bond = getTreasuryBond(symbol);
    const now = Date.now();
    const currentPrice = bond
      ? lots.reduce(
          (sum, lot) =>
            sum +
            lot.remaining_quantity *
              getBondAccruedUnitValue(bond, lot.opened_at, now),
          0,
        ) / quantity
      : quote && quote.price > 0
        ? quote.price
        : averageBuyPrice;
    const marginCost = lots.reduce((sum, lot) => {
      const lotLeverage = lot.leverage > 0 ? lot.leverage : 1;
      return sum + (lot.remaining_quantity * lot.buy_price) / lotLeverage;
    }, 0);
    const effectiveLeverage = marginCost > 0 ? totalCost / marginCost : 1;
    const hasLiveQuote = Boolean(quote && quote.price > 0);
    const firstLot = lots.reduce(
      (earliest, lot) => Math.min(earliest, lot.opened_at),
      lots[0].opened_at,
    );
    const firstLeveragedLot = lots.reduce((earliest, lot) => {
      const lotLeverage = lot.leverage > 0 ? lot.leverage : 1;
      return lotLeverage > 1 ? Math.min(earliest, lot.opened_at) : earliest;
    }, Number.POSITIVE_INFINITY);
    const liquidationCheckStart = Number.isFinite(firstLeveragedLot)
      ? firstLeveragedLot
      : firstLot;
    const financingCost = lots.reduce((sum, lot) => {
      const lotLeverage = lot.leverage > 0 ? lot.leverage : 1;
      const notional = lot.remaining_quantity * lot.buy_price;
      const margin = notional / lotLeverage;
      const borrowed = Math.max(0, notional - margin);
      return (
        sum +
        calculateFinancingCost(
          borrowed,
          getFinancingRate(kind),
          lot.opened_at,
          now,
        )
      );
    }, 0);
    const purchaseHistory = buildActivePurchaseHistory(
      lots,
      kind,
      currentPrice,
      hasLiveQuote,
      now,
    );
    const liquidationPrice =
      purchaseHistory.length === 1
        ? purchaseHistory[0].liquidationPrice
        : 0;
    const needsLiquidation = purchaseHistory.some(
      (position) => position.needsLiquidation,
    );
    const rawProfit = quantity * currentPrice - totalCost - financingCost;
    const profitCurrency = Math.max(-marginCost, rawProfit);
    const totalValue = getPositionEquity(marginCost, profitCurrency);
    const profitPercent =
      marginCost > 0 ? (profitCurrency / marginCost) * 100 : 0;

    items.push({
      id: `${category.id}-${symbol}`,
      symbol,
      name: lots.find((lot) => lot.name)?.name ?? symbol,
      exchange,
      category: kind,
      currency: instrumentCurrency,
      ownedQuantity: quantity,
      leverage: effectiveLeverage,
      marginValue: marginCost,
      financingCost,
      liquidationPrice,
      needsLiquidation,
      averageBuyPrice,
      currentPrice,
      totalValue,
      profitCurrency,
      profitPercent,
      firstPurchasedDate: dateOnly(firstLot),
      firstPurchasedAt: firstLot,
      liquidationCheckStart,
      returns: {
        oneMonth: 0,
        threeMonths: 0,
        oneYear: quote?.changePercent ?? 0,
      },
      description: info.description,
      assetClassInfo: info.assetClassInfo,
      riskLevel: info.riskLevel,
      purchaseHistory,
      salesHistory: buildHistory(transactions, symbol, "SELL"),
    });
  }

  let totalValue = 0;
  let costValue = 0;

  for (const item of items) {
    const currentWalletPrice = convertCurrency(
      item.currentPrice,
      item.currency,
      walletCurrency,
      rates,
    );
    const costWalletPrice = convertCurrency(
      item.averageBuyPrice,
      item.currency,
      walletCurrency,
      rates,
    );
    const marginWallet = (item.ownedQuantity * costWalletPrice) / item.leverage;
    const financingWallet = convertCurrency(
      item.financingCost,
      item.currency,
      walletCurrency,
      rates,
    );
    const profitWallet =
      item.ownedQuantity * (currentWalletPrice - costWalletPrice) -
      financingWallet;
    totalValue += getPositionEquity(marginWallet, profitWallet);
    costValue += marginWallet;
  }

  const profitCurrency = totalValue - costValue;
  const profitPercent = costValue > 0 ? (profitCurrency / costValue) * 100 : 0;

  return {
    id: kind,
    categoryId: category.id,
    kind,
    title: pillar.title,
    subtitle: pillar.description,
    pastelBgLight: pillar.pastelLight,
    pastelBgDark: pillar.pastelDark,
    accentColor: pillar.color,
    totalValue,
    profitCurrency,
    profitPercent,
    items,
  };
}

/**
 * Dostawca kontekstu portfeli; musi być wewnątrz `ThemeProvider`
 * (konto, kursy walut, stan logowania).
 *
 * @param props Elementy potomne.
 */
export function PortfolioProvider({ children }: PropsWithChildren) {
  const { activeAccount, rates, loggedIn } = useTheme();
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [activeWalletId, setActiveWalletIdState] = useState<number | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const pendingOrdersProcessed = useRef<number | null>(null);
  const dividendsProcessed = useRef<number | null>(null);
  const liquidatingRef = useRef<Set<string>>(new Set());
  const liquidationScanAtRef = useRef(0);
  const liquidationScanInFlightRef = useRef(false);

  const load = useCallback(
    async (options?: {
      forceRefresh?: boolean;
      background?: boolean;
    }): Promise<Portfolio[]> => {
      const currentRequest = ++requestId.current;
      await Promise.resolve();
      if (!options?.background) setLoading(true);

      try {
        const userId = activeAccount?.id ?? 1;

        if (
          loggedIn &&
          !options?.background &&
          pendingOrdersProcessed.current !== userId
        ) {
          pendingOrdersProcessed.current = userId;
          try {
            await processPendingOrders(userId);
          } catch (error) {
            console.error(
              "Nie udało się przetworzyć zleceń oczekujących:",
              error,
            );
          }
        }

        if (
          loggedIn &&
          !options?.background &&
          dividendsProcessed.current !== userId
        ) {
          dividendsProcessed.current = userId;
          try {
            await processDueStockDividends(userId, rates);
          } catch (error) {
            console.error("Nie udało się przetworzyć dywidend:", error);
            notify({
              variant: "error",
              title: "Nie udało się sprawdzić dywidend",
              message:
                "Wystąpił błąd podczas wczytywania historii dywidend. Zostanie ponowiona próba przy następnym uruchomieniu.",
              category: NOTIFICATION_GROUPS.transactions,
            });
          }
        }

        const wallets = await getWallets(userId);

        const snapshots = await Promise.all(
          wallets.map(async (wallet: Wallet) => {
            const [categories, positions, transactions, orders] =
              await Promise.all([
                getCategories(wallet.id),
                getPositions(wallet.id),
                getTransactions(wallet.id),
                getPendingOrders(wallet.id),
              ]);
            return { wallet, categories, positions, transactions, orders };
          }),
        );

        const instruments = new Map<
          string,
          { symbol: string; exchange?: string }
        >();
        for (const snapshot of snapshots) {
          for (const position of snapshot.positions) {
            if (position.remaining_quantity <= 0) continue;
            instruments.set(quoteKey(position.symbol, position.exchange), {
              symbol: position.symbol,
              exchange: position.exchange ?? undefined,
            });
          }
        }

        const quotes = instruments.size
          ? await getStockQuotesBatch(Array.from(instruments.values()), {
              forceRefresh: options?.forceRefresh,
            })
          : {};

        const next = snapshots.map((snapshot): Portfolio => {
          const categories = snapshot.categories.map((category) =>
            buildCategory(
              category,
              snapshot.positions,
              snapshot.transactions,
              quotes,
              snapshot.wallet.currency,
              rates,
            ),
          );

          const assetsValue = categories.reduce(
            (sum, category) => sum + category.totalValue,
            0,
          );
          const costValue = categories.reduce(
            (sum, category) =>
              sum + category.totalValue - category.profitCurrency,
            0,
          );
          const profitCurrency = categories.reduce(
            (sum, category) => sum + category.profitCurrency,
            0,
          );

          const pendingOrders: PendingOrderItem[] = snapshot.orders.map(
            (order) => ({
              id: order.id,
              type: order.type,
              symbol: order.symbol,
              name: order.name ?? order.symbol,
              exchange: order.exchange ?? "",
              currency: order.currency ?? snapshot.wallet.currency,
              quantity: order.quantity,
              referencePrice: order.reference_price,
              tolerancePercent: order.tolerance_percent,
              scheduledAt: order.scheduled_at,
              createdAt: order.created_at,
              reservedAmount: order.reserved_amount,
              positionId: order.position_id ?? undefined,
            }),
          );
          const reservedCash = pendingOrders.reduce(
            (sum, order) => sum + order.reservedAmount,
            0,
          );

          return {
            id: String(snapshot.wallet.id),
            walletId: snapshot.wallet.id,
            name: snapshot.wallet.name,
            currency: snapshot.wallet.currency,
            currencySymbol: currencySymbol(snapshot.wallet.currency),
            cashBalance: snapshot.wallet.balance,
            reservedCash,
            assetsValue,
            totalValue: snapshot.wallet.balance + reservedCash + assetsValue,
            profitCurrency,
            profitPercent:
              costValue > 0 ? (profitCurrency / costValue) * 100 : 0,
            categories,
            pendingOrders,
          };
        });

        if (requestId.current === currentRequest) {
          try {
            await createDailySnapshots(
              userId,
              next.map((portfolio) => ({
                wallet_id: portfolio.walletId,
                cash_balance: portfolio.cashBalance,
                assets_value: portfolio.assetsValue,
                profit: portfolio.profitCurrency,
              })),
            );
          } catch (error) {
            console.error(
              "Nie udało się zapisać dziennych snapshotów portfeli:",
              error,
            );
          }
        }

        if (requestId.current === currentRequest) {
          setPortfolios(next);
        }
        return next;
      } catch (error) {
        console.error("Nie udało się wczytać portfeli:", error);
        if (requestId.current === currentRequest) {
          setPortfolios([]);
        }
        return [];
      } finally {
        if (requestId.current === currentRequest) {
          setLoading(false);
        }
      }
    },
    [activeAccount, loggedIn, rates],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeQuoteDetails(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void load({ background: true });
      }, 150);
    });

    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [load]);

  useEffect(() => {
    const refreshPortfolioQuotes = () => {
      if (AppState.currentState !== "active") return;
      void load({ forceRefresh: true, background: true });
    };

    const interval = setInterval(refreshPortfolioQuotes, 2 * 60 * 1000);
    const subscription = AppState.addEventListener(
      "change",
      (state: AppStateStatus) => {
        if (state === "active") {
          // Po powrocie z tła sprawdzamy zaległe likwidacje od razu.
          liquidationScanAtRef.current = 0;
          refreshPortfolioQuotes();
        }
      },
    );

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [load]);

  useEffect(() => {
    if (!loggedIn || loading) return;
    if (liquidationScanInFlightRef.current) return;

    const now = Date.now();
    if (now - liquidationScanAtRef.current < 60_000) return;

    const liquidationKey = (walletId: number, positionId: number): string =>
      `${walletId}:${positionId}`;

    const candidates = portfolios.flatMap((portfolio) =>
      portfolio.categories.flatMap((category) =>
        category.items
          .flatMap((item) =>
            item.purchaseHistory
              .filter(
                (position) =>
                  position.leverage > 1 &&
                  position.liquidationPrice > 0 &&
                  !liquidatingRef.current.has(
                    liquidationKey(portfolio.walletId, position.positionId),
                  ),
              )
              .map((position) => ({ portfolio, item, position })),
          ),
      ),
    );

    liquidationScanAtRef.current = now;

    if (candidates.length === 0) return;

    liquidationScanInFlightRef.current = true;

    void (async () => {
      try {
        for (const { portfolio, item, position } of candidates) {
          const key = liquidationKey(portfolio.walletId, position.positionId);
          if (liquidatingRef.current.has(key)) continue;
          liquidatingRef.current.add(key);

          try {
            const elapsed = Math.max(0, now - position.openedAt);
            const interval = getLiquidationCandleInterval(elapsed);
            const candles = await getStockCandles(
              item.symbol,
              interval,
              getLiquidationCandleDays(elapsed),
              item.exchange || undefined,
            );
            const fill = candles
              ? findLiquidationFill(
                  candles,
                  position.liquidationPrice,
                  position.openedAt,
                  getLiquidationCandleDurationMs(interval),
                )
              : null;

            if (!fill && !position.needsLiquidation) {
              liquidatingRef.current.delete(key);
              continue;
            }

            const execution = fill ?? {
              price: item.currentPrice,
              timestamp: now,
            };
            const fxRate = convertCurrency(
              1,
              item.currency,
              portfolio.currency,
              rates,
            );

            const openPosition = (await getPositions(portfolio.walletId)).find(
              (current) =>
                current.id === position.positionId &&
                current.remaining_quantity > 0,
            );
            if (!openPosition) {
              liquidatingRef.current.delete(key);
              continue;
            }

            await createTransaction({
              id_wallet: portfolio.walletId,
              symbol: item.symbol,
              type: "SELL",
              quantity: openPosition.remaining_quantity,
              price: execution.price,
              createdAt: execution.timestamp,
              currency: item.currency,
              exchange: item.exchange,
              name: item.name,
              fxRate,
              positionId: openPosition.id,
            });

            const executionDate = new Date(execution.timestamp).toLocaleString(
              "pl-PL",
            );
            notify({
              variant: "warning",
              title: "Automatyczna likwidacja",
              category: NOTIFICATION_GROUPS.transactions,
              message: `${item.symbol}: pozycja ${position.leverage.toLocaleString("pl-PL", { maximumFractionDigits: 2 })}:1 została zamknięta po ${execution.price.toLocaleString("pl-PL", { maximumFractionDigits: 4 })} ${item.currency} (${executionDate}).`,
            });
          } catch (error) {
            console.error(
              "Nie udało się automatycznie zlikwidować pozycji:",
              error,
            );
            // Wpis zostaje, aby nie ponawiać likwidacji przy każdym odświeżeniu
          }
        }

        await load({ forceRefresh: true, background: true });
      } finally {
        liquidationScanInFlightRef.current = false;
      }
    })();
  }, [portfolios, loggedIn, loading, load, rates]);

  const setActiveWalletId = useCallback((walletId: number) => {
    setActiveWalletIdState(walletId);
  }, []);

  const effectiveWalletId = portfolios.some(
    (portfolio) => portfolio.walletId === activeWalletId,
  )
    ? activeWalletId
    : (portfolios[0]?.walletId ?? null);

  const activePortfolio = useMemo(
    () =>
      portfolios.find(
        (portfolio) => portfolio.walletId === effectiveWalletId,
      ) ?? null,
    [effectiveWalletId, portfolios],
  );

  const value = useMemo(
    () => ({
      portfolios,
      activePortfolio,
      activeWalletId: effectiveWalletId,
      setActiveWalletId,
      loading,
      reload: load,
    }),
    [
      activePortfolio,
      effectiveWalletId,
      load,
      loading,
      portfolios,
      setActiveWalletId,
    ],
  );

  return (
    <PortfolioContext.Provider value={value}>
      {children}
    </PortfolioContext.Provider>
  );
}

/**
 * Dostęp do portfeli i ich odświeżania.
 *
 * @returns Wartość kontekstu portfeli.
 * @throws Error Poza {@link PortfolioProvider}.
 */
export function usePortfolios(): PortfolioContextValue {
  const context = useContext(PortfolioContext);
  if (!context) {
    throw new Error("usePortfolios must be used inside PortfolioProvider");
  }
  return context;
}
