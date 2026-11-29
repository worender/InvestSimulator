/**
 * Sekcja obserwowanych instrumentów na ekranie głównym.
 *
 * @module src/components/WatchedInstrumentsSection
 */

import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  getCachedQuoteDetails,
  getStockQuoteDetails,
  searchInstruments,
  type StockQuoteDetails,
} from "../api/marketService";
import {
  getPortfolio,
  getTopFavoriteAssets,
  type PortfolioItem,
} from "../database/database";
import { MOCK_PORTFOLIOS } from "../database/mockPortfolioData";
import {
  useDisplayCurrency,
} from "../displayCurrency";
import { useTheme } from "../theme";
import { DEFAULT_WATCHLIST, type WatchlistInstrument } from "../watchlist";
import { InstrumentRow } from "./InstrumentRow";
import { ModalChartView } from "./ModalChartView";


/** Posiadana pozycja w instrumencie. */
type Holding = {
  /** Liczba jednostek. */
  quantity: number;
  /** Średnia cena zakupu. */
  averagePrice: number;
  /** Waluta ceny zakupu. */
  currency?: string;
};

/** Symbole Yahoo, które w portfelu występują pod inną nazwą (np. `BTC-USD` → `BTC`). */
const HOLDING_ALIASES: Record<string, string> = {
  "BTC-USD": "BTC",
  "ETH-USD": "ETH",
};

/** Pozycje z przykładowych portfeli (`MOCK_PORTFOLIOS`), używane, gdy nie ma ich w bazie. */
const MOCK_HOLDINGS = new Map<string, Holding>();
for (const portfolio of MOCK_PORTFOLIOS) {
  for (const category of portfolio.categories) {
    for (const item of category.items) {
      if (item.ownedQuantity > 0) {
        MOCK_HOLDINGS.set(item.symbol, {
          quantity: item.ownedQuantity,
          averagePrice: item.averageBuyPrice,
          currency: item.currency,
        });
      }
    }
  }
}

/**
 * Formatuje procent ze znakiem `+` dla wartości nieujemnych.
 *
 * @param value Wartość w procentach.
 * @returns Np. `"+2.35%"`.
 */
const formatPercent = (value: number) =>
  `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;

/**
 * Lista obserwowanych instrumentów z bieżącą ceną, zmianą dzienną i — jeśli
 * instrument jest w portfelu — wynikiem pozycji (kwotowym i procentowym).
 *
 * Instrumenty to 4 najczęściej odwiedzane ulubione aktywa aktywnego konta
 * (`getTopFavoriteAssets`), uzupełnione o nazwę i giełdę z wyszukiwarki. Gdy
 * konto nie ma ulubionych, pokazywane są `DEFAULT_WATCHLIST` z podpowiedzią,
 * jak dodać własne. Notowania z pamięci podręcznej są pokazywane od razu, a potem odświeżane.
 * Pozycje są brane z bazy (`getPortfolio`, wszystkie portfele), a gdy ich tam
 * nie ma — z przykładowych portfeli. Gdy waluta notowania różni się od waluty
 * zakupu, cena jest przeliczana po bieżących kursach. Dotknięcie wiersza otwiera
 * {@link ModalChartView}.
 */
export function WatchedInstrumentsSection() {
  const { colors, rates, activeAccount } = useTheme();
  const [usingDefaults, setUsingDefaults] = useState(false);
  const display = useDisplayCurrency();
  const [instruments, setInstruments] = useState<WatchlistInstrument[]>([]);
  const cachedInitial = useMemo(() => {
    const map: Record<string, StockQuoteDetails | null> = {};
    let allFound = instruments.length > 0;
    for (const inst of instruments) {
      const cached = getCachedQuoteDetails(inst.symbol, inst.exchange);
      if (cached) {
        map[inst.symbol] = cached;
      } else {
        allFound = false;
      }
    }
    return { map, allFound };
  }, [instruments]);

  const [quotes, setQuotes] = useState<
    Record<string, StockQuoteDetails | null>
  >(cachedInitial.map);
  const [dbHoldings, setDbHoldings] = useState<Record<string, Holding>>({});
  const [loading, setLoading] = useState(!cachedInitial.allFound);
  const [selected, setSelected] = useState<WatchlistInstrument | null>(null);

  useEffect(() => {
    let active = true;
  
    const loadFavoriteInstruments = async () => {
      if (!activeAccount) {
        setUsingDefaults(true);
        setInstruments([...DEFAULT_WATCHLIST]);
        return;
      }
  
      const assets = await getTopFavoriteAssets(activeAccount.id, 4);

      if (assets.length === 0) {
        setUsingDefaults(true);
        setInstruments([...DEFAULT_WATCHLIST]);
        return;
      }

      setUsingDefaults(false);
  
      const resolved = await Promise.all(
        assets.map(async (asset) => {
          const results = await searchInstruments(asset.symbol);
          const match = results.find(
            (item) =>
              item.symbol.trim().toUpperCase() ===
              asset.symbol.trim().toUpperCase(),
          );
  
        const quote = await getStockQuoteDetails(asset.symbol, match?.exchange);
          return {
            symbol: asset.symbol,
            name: match?.name ?? asset.symbol,
            exchange: match?.exchange || match?.exchangeName || "",
            currency: quote?.currency ?? "PLN",
          };
        }),
      );
  
      if (active) {
        setInstruments(resolved);
      }
    };
  
    void loadFavoriteInstruments();
  
    return () => {
      active = false;
    };
  }, [activeAccount]);


  useEffect(() => {
    let active = true;
    

    const loadQuotes = async () => {
      if (!cachedInitial.allFound) {
        setLoading(true);
      }

      const entries = await Promise.all(
        instruments.map(async (instrument) => {
          const quote = await getStockQuoteDetails(
            instrument.symbol,
            instrument.exchange,
          );
          return [instrument.symbol, quote] as const;
        }),
      );
      if (!active) return;
      setQuotes(Object.fromEntries(entries));
      setLoading(false);
    };

    void loadQuotes();

    return () => {
      active = false;
    };
  }, [instruments, cachedInitial.allFound]);

  useEffect(() => {
    let active = true;

    getPortfolio()
      .then((items: PortfolioItem[]) => {
        if (!active) return;
        const next: Record<string, Holding> = {};
        for (const item of items) {
          next[item.symbol] = {
            quantity: item.quantity,
            averagePrice: item.average_price,
          };
        }
        setDbHoldings(next);
      })
      .catch(() => {
        if (active) setDbHoldings({});
      });

    return () => {
      active = false;
    };
  }, []);

  const findHolding = (symbol: string): Holding | undefined => {
    const alias = HOLDING_ALIASES[symbol];
    return (
      dbHoldings[symbol] ??
      (alias ? dbHoldings[alias] : undefined) ??
      MOCK_HOLDINGS.get(symbol) ??
      (alias ? MOCK_HOLDINGS.get(alias) : undefined)
    );
  };

  if (instruments.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: colors.text }]}>
          Brak obserwowanych instrumentów
        </Text>
        <Text style={[styles.emptyCopy, { color: colors.textMuted }]}>
          Otwórz szczegóły instrumentu i dotknij serca, aby dodać go do
          obserwowanych.
        </Text>
      </View>
    );
  }

  return (
    <View>
      {instruments.map((instrument, index) => {
        const quote = quotes[instrument.symbol];
        const holding = findHolding(instrument.symbol);
        const holdingCurrency =
          holding?.currency ?? quote?.currency ?? instrument.currency;
        const quotePrice =
          quote && holding?.currency && quote.currency !== holding.currency
            ? quote.price *
              ((rates[quote.currency] ?? 1) / (rates[holding.currency] ?? 1))
            : quote?.price;
        const profit =
          holding && typeof quotePrice === "number" && quotePrice > 0
            ? (quotePrice - holding.averagePrice) * holding.quantity
            : null;
        const profitPercent =
          holding &&
          typeof quotePrice === "number" &&
          quotePrice > 0 &&
          holding.averagePrice > 0
            ? ((quotePrice - holding.averagePrice) / holding.averagePrice) * 100
            : null;
        const profitTone =
          (profit ?? 0) >= 0 ? colors.positive : colors.negative;

        return (
          <InstrumentRow
            key={instrument.symbol}
            symbol={instrument.symbol}
            name={instrument.name}
            exchangeName={instrument.exchange}
            price={quote?.price}
            changePercent={quote?.changePercent}
            currency={quote?.currency ?? instrument.currency}
            divider={index < instruments.length - 1}
            loading={loading}
            onPress={() => setSelected(instrument)}
            secondary={
              profit !== null && profitPercent !== null ? (
                <Text
                  numberOfLines={1}
                  style={[styles.profit, { color: profitTone }]}
                >
                  {`${profit >= 0 ? "+" : "-"}${display.formatMoneyForDisplay(profit, holdingCurrency)} (${formatPercent(profitPercent)})`}
                </Text>
              ) : null
            }
          />
        );
      })}

      {usingDefaults && (
        <Text
          style={[styles.defaultNotice, { color: colors.textMuted }]}
        >
          Tutaj pojawią się aktywa oznaczone serduszkiem
        </Text>
      )}

      {selected && (
        <ModalChartView
          instrument={{
            stock: selected.symbol,
            title: selected.name.toUpperCase(),
            currency: selected.currency,
            symbol: display.displaySymbol(selected.currency),
            exchange: selected.exchange,
          }}
          onClose={() => setSelected(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  profit: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 3,
  },
  empty: {
    alignItems: "center",
    paddingVertical: 26,
    paddingHorizontal: 16,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 2,
  },
  emptyCopy: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  defaultNotice: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    padding: 16,
  },
});
