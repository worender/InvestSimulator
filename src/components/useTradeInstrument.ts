/**
 * Hook budujący instrument do panelu transakcji: bieżąca cena, waluta,
 * status rynku i posiadana ilość w aktywnym portfelu.
 *
 * @module src/components/useTradeInstrument
 */
import { useEffect, useMemo, useState } from "react";
import {
  getInstrumentQuote,
  getStockQuoteDetails,
  type StockFinancialData,
} from "../api/marketService";
import {
  MARKET_CATEGORY_LABELS,
  type InstrumentMarketCategory,
} from "../instrumentCategories";
import { usePortfolios } from "../portfolio/PortfolioProvider";
import type { TradeInstrument } from "../portfolio/types";
import { useInstrumentQuote } from "../quotes";

/** Parametry {@link useTradeInstrument}. */
interface UseTradeInstrumentParams {
  symbol: string;
  name: string;
  exchange: string;
  /** Waluta zapasowa, gdy brak notowania na żywo. */
  currency: string;
  marketCategory: InstrumentMarketCategory;
  quoteType?: string;
  financialData?: StockFinancialData | null;
}

/**
 * Zwraca instrument gotowy do {@link TradePanel} oraz posiadaną ilość.
 *
 * @param params Dane instrumentu.
 */
export function useTradeInstrument({
  symbol,
  name,
  exchange,
  currency,
  marketCategory,
  quoteType,
  financialData,
}: UseTradeInstrumentParams) {
  const { activePortfolio } = usePortfolios();
  const [isMarketOpen, setIsMarketOpen] = useState(false);

  useEffect(() => {
    let active = true;

    getInstrumentQuote(symbol, exchange).then((quote) => {
      if (active) setIsMarketOpen(quote?.isOpen ?? false);
    });

    return () => {
      active = false;
    };
  }, [exchange, symbol]);

  const liveQuote = useInstrumentQuote(symbol, exchange);

  useEffect(() => {
    if (!symbol) return;
    void getStockQuoteDetails(symbol, exchange);
  }, [exchange, symbol]);

  const price =
    liveQuote && liveQuote.price > 0
      ? liveQuote.price
      : (financialData?.price ?? 0);
  const quoteCurrency = liveQuote?.currency ?? currency;
  const changePercent =
    liveQuote?.changePercent ?? financialData?.changePercent ?? 0;

  const tradeInstrument = useMemo<TradeInstrument>(
    () => ({
      symbol,
      name,
      exchange,
      currency: quoteCurrency,
      price,
      changePercent,
      isMarketOpen,
      categoryLabel: `${MARKET_CATEGORY_LABELS[marketCategory]} · ${exchange}`,
      pillarKey: marketCategory,
      quoteType,
      marketOpenTimeInfo: "Rynek jest obecnie zamknięty.",
    }),
    [
      changePercent,
      exchange,
      isMarketOpen,
      marketCategory,
      name,
      price,
      quoteCurrency,
      quoteType,
      symbol,
    ],
  );

  const ownedQuantity = useMemo(() => {
    const upper = symbol.toUpperCase();
    const alias = upper.endsWith("-USD") ? upper.slice(0, -4) : null;
    return (
      activePortfolio?.categories
        .flatMap((category) => category.items)
        .filter(
          (item) =>
            item.symbol.toUpperCase() === upper ||
            (alias !== null && item.symbol.toUpperCase() === alias),
        )
        .reduce((sum, item) => sum + item.ownedQuantity, 0) ?? 0
    );
  }, [activePortfolio, symbol]);

  return { tradeInstrument, ownedQuantity, isMarketOpen };
}
