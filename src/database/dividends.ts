/**
 * Sprawdza historyczne dywidendy akcji oraz atomowo dopisuje kwalifikujące się
 * wypłaty do salda portfeli.
 *
 * @module src/database/dividends
 */
import { getStockDividendEvents } from "../api/marketService";
import { convertCurrency, currencySymbol } from "../currency";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";
import { resolvePillarKey } from "../portfolio/pillars";
import {
  creditStockDividend,
  getCategories,
  getPositions,
  getWallets,
} from "./database";

/**
 * Sprawdza ex-date dla wszystkich akcji portfeli użytkownika. Historia zakupów
 * pozwala rozliczyć także dywidendę, gdy akcje zostały sprzedane po ex-date.
 *
 * @param userId Użytkownik, którego portfele mają zostać sprawdzone.
 * @param rates Kursy walut używane w chwili księgowania.
 * @param now Bieżący czas w ms; parametr ułatwia deterministyczne testy.
 */
export async function processDueStockDividends(
  userId: number,
  rates: Record<string, number>,
  now = Date.now(),
): Promise<void> {
  const wallets = await getWallets(userId);
  const credited = new Map<
    number,
    { walletName: string; currency: string; amount: number; symbols: Set<string> }
  >();
  const failedSymbols = new Set<string>();

  for (const wallet of wallets) {
    const [categories, positions] = await Promise.all([
      getCategories(wallet.id),
      getPositions(wallet.id),
    ]);
    const stockCategoryIds = new Set(
      categories
        .filter(
          (category) =>
            resolvePillarKey(category.kind, category.name) === "stocks",
        )
        .map((category) => category.id),
    );
    const symbols = new Map<
      string,
      { exchange?: string; firstPurchaseAt: number }
    >();

    for (const position of positions) {
      if (!stockCategoryIds.has(position.category_id)) continue;
      const current = symbols.get(position.symbol);
      if (!current) {
        symbols.set(position.symbol, {
          exchange: position.exchange ?? undefined,
          firstPurchaseAt: position.opened_at,
        });
      } else {
        current.firstPurchaseAt = Math.min(
          current.firstPurchaseAt,
          position.opened_at,
        );
        current.exchange ??= position.exchange ?? undefined;
      }
    }

    for (const [symbol, details] of symbols) {
      try {
        const events = await getStockDividendEvents(
          symbol,
          details.exchange,
          details.firstPurchaseAt,
        );
        for (const event of events) {
          if (event.exDate > now) continue;
          const payment = await creditStockDividend({
            id_wallet: wallet.id,
            symbol,
            exDate: event.exDate,
            amountPerShare: event.amountPerShare,
            currency: event.currency,
            fxRate: convertCurrency(
              1,
              event.currency,
              wallet.currency,
              rates,
            ),
          });
          if (!payment || payment.net_amount <= 0) continue;

          const summary = credited.get(wallet.id) ?? {
            walletName: wallet.name,
            currency: wallet.currency,
            amount: 0,
            symbols: new Set<string>(),
          };
          summary.amount += payment.net_amount;
          summary.symbols.add(symbol);
          credited.set(wallet.id, summary);
        }
      } catch (error) {
        console.error(`Nie udało się rozliczyć dywidend ${symbol}:`, error);
        failedSymbols.add(symbol);
      }
    }
  }

  if (credited.size === 0 && failedSymbols.size === 0) return;

  const creditedText = [...credited.values()]
    .map(
      (summary) =>
        `${summary.walletName}: ${summary.amount.toLocaleString("pl-PL", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} ${currencySymbol(summary.currency)} (${[...summary.symbols].join(", ")})`,
    )
    .join("; ");
  const failureText =
    failedSymbols.size > 0
      ? `Nie udało się sprawdzić: ${[...failedSymbols].join(", ")}. Spróbujemy ponownie przy następnym uruchomieniu.`
      : "";
  const message = [
    creditedText
      ? `Zaksięgowano netto: ${creditedText}. Podatek 19% został potrącony przed wpłatą.`
      : "",
    failureText,
  ]
    .filter(Boolean)
    .join(" ");

  notify({
    variant: failedSymbols.size > 0 ? "warning" : "success",
    title:
      failedSymbols.size > 0
        ? "Sprawdzanie dywidend zakończone częściowo"
        : "Otrzymano dywidendę",
    category: NOTIFICATION_GROUPS.transactions,
    message,
  });
}
