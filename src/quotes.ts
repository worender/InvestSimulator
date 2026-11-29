import { useSyncExternalStore } from "react";
import {
  getCachedQuoteDetails,
  getQuoteDetailsVersion,
  subscribeQuoteDetails,
  type StockQuoteDetails,
} from "./api/marketService";

export function useQuoteDetailsVersion(): number {
  return useSyncExternalStore(
    subscribeQuoteDetails,
    getQuoteDetailsVersion,
    getQuoteDetailsVersion,
  );
}

export function useInstrumentQuote(
  symbol?: string,
  exchange?: string,
): StockQuoteDetails | null {
  useQuoteDetailsVersion();
  if (!symbol) return null;
  return getCachedQuoteDetails(symbol, exchange);
}
