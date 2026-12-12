/**
 * Typ instrumentu listy obserwowanych.
 *
 * Obserwowane instrumenty są zapisywane w bazie (`favorite_assets`).
 *
 * @module src/watchlist
 */

/** Instrument na liście obserwowanych. */
export type WatchlistInstrument = {
  /** Symbol instrumentu (klucz unikalności na liście). */
  symbol: string;
  /** Nazwa wyświetlana. */
  name: string;
  /** Giełda notowań, np. `"GPW"`. */
  exchange: string;
  /** Waluta notowań, np. `"PLN"`. */
  currency: string;
};
