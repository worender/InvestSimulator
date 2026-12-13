/**
 * Hooki React do odczytu notowań z pamięci podręcznej `marketService`.
 * Komponent przerenderowuje się po każdej zmianie tej pamięci.
 *
 * @module src/quotes
 */
import { useSyncExternalStore } from "react";
import {
  getCachedQuoteDetails,
  getQuoteDetailsVersion,
  subscribeQuoteDetails,
  type StockQuoteDetails,
} from "./api/marketService";

/**
 * Subskrybuje zmiany pamięci notowań.
 *
 * @returns Numer wersji, rosnący przy każdej zmianie.
 */
export function useQuoteDetailsVersion(): number {
  return useSyncExternalStore(
    subscribeQuoteDetails,
    getQuoteDetailsVersion,
    getQuoteDetailsVersion,
  );
}

/**
 * Notowanie instrumentu z pamięci podręcznej (bez zapytania do sieci).
 *
 * @param symbol Symbol instrumentu.
 * @param exchange Giełda.
 * @returns Notowanie albo `null`, gdy brak symbolu lub danych.
 */
export function useInstrumentQuote(
  symbol?: string,
  exchange?: string,
): StockQuoteDetails | null {
  useQuoteDetailsVersion();
  if (!symbol) return null;
  return getCachedQuoteDetails(symbol, exchange);
}
