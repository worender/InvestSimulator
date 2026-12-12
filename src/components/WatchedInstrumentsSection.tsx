/**
 * Sekcja obserwowanych instrumentów na ekranie głównym.
 *
 * @module src/components/WatchedInstrumentsSection
 */

import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { useIsFocused, useRouter } from "expo-router";
import {
  getCachedQuoteDetails,
  getStockQuoteDetails,
  searchInstruments,
  type StockQuoteDetails,
} from "../api/marketService";
import { getTopFavoriteAssets } from "../database/database";
import { useDisplayCurrency } from "../displayCurrency";
import { usePortfolios } from "../portfolio/PortfolioProvider";
import { useQuoteDetailsVersion } from "../quotes";
import { useTheme } from "../theme";
import type { WatchlistInstrument } from "../watchlist";
import { InstrumentCard } from "./InstrumentCard";
import { InstrumentRow } from "./InstrumentRow";
import { Section } from "./Section";
import { ShowAllLink } from "./ShowAllLink";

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
 * (`getTopFavoriteAssets`), uzupełnione o nazwę i giełdę z wyszukiwarki. Przy
 * większej liczbie ulubionych pod listą pojawia się link „Pokaż wszystkie”
 * prowadzący do zakładki „Obserwowane” na ekranie „Rynek”. Gdy konto nie ma
 * ulubionych, sekcja nie jest renderowana. Notowania z pamięci podręcznej są
 * pokazywane od razu, a potem odświeżane.
 * Pozycje są brane z aktywnego portfela (`usePortfolios`). Gdy waluta notowania
 * różni się od waluty zakupu, cena jest przeliczana po bieżących kursach.
 * Dotknięcie wiersza otwiera {@link InstrumentCard}.
 */
export function WatchedInstrumentsSection() {
  const { colors, rates, activeAccount } = useTheme();
  const isFocused = useIsFocused();
  const router = useRouter();
  const [refreshKey, setRefreshKey] = useState(0);
  const display = useDisplayCurrency();
  const { activePortfolio } = usePortfolios();
  useQuoteDetailsVersion();

  const [instruments, setInstruments] = useState<WatchlistInstrument[]>([]);
  const [hasMore, setHasMore] = useState(false);

  const holdings = useMemo(() => {
    const map: Record<string, Holding> = {};
    for (const category of activePortfolio?.categories ?? []) {
      for (const item of category.items) {
        map[item.symbol] = {
          quantity: item.ownedQuantity,
          averagePrice: item.averageBuyPrice,
          currency: item.currency,
        };
      }
    }
    return map;
  }, [activePortfolio]);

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
  const [loading, setLoading] = useState(!cachedInitial.allFound);
  const [selected, setSelected] = useState<WatchlistInstrument | null>(null);

  useEffect(() => {
    let active = true;

    const loadFavoriteInstruments = async () => {
      if (!activeAccount) {
        setInstruments([]);
        setHasMore(false);
        return;
      }

      const assets = await getTopFavoriteAssets(activeAccount.id, 5);

      if (!active) return;

      setHasMore(assets.length > 4);

      if (assets.length === 0) {
        setInstruments([]);
        return;
      }

      const resolved = await Promise.all(
        assets.slice(0, 4).map(async (asset) => {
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
  }, [activeAccount, isFocused, refreshKey]);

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

  const findHolding = (symbol: string): Holding | undefined => {
    const alias = HOLDING_ALIASES[symbol];
    return holdings[symbol] ?? (alias ? holdings[alias] : undefined);
  };

  if (instruments.length === 0) {
    return null;
  }

  return (
    <Section label="Obserwowane">
      {instruments.map((instrument, index) => {
        const quote =
          getCachedQuoteDetails(instrument.symbol, instrument.exchange) ??
          quotes[instrument.symbol];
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

      {hasMore && (
        <ShowAllLink
          onPress={() =>
            router.push({ pathname: "/market", params: { tab: "watchlist" } })
          }
        />
      )}

      {selected && (
        <InstrumentCard
          instrument={{
            stock: selected.symbol,
            title: selected.name.toUpperCase(),
            currency: selected.currency,
            symbol: selected.symbol,
            exchange: selected.exchange,
          }}
          onClose={() => {
            setSelected(null);
            setRefreshKey((current) => current + 1);
          }}
        />
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  profit: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 3,
  },
});
