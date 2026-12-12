/**
 * Koszty transakcji: spread zależny od waluty instrumentu i opłata za
 * przewalutowanie ({@link FX_FEE_PERCENT}), gdy waluta instrumentu różni się od
 * waluty portfela. Kupno płaci połowę spreadu więcej, sprzedaż dostaje połowę
 * spreadu mniej. Obligacje skarbowe są wolne od opłat.
 *
 * @module src/pricing
 */
import { isTreasuryBond } from "./bonds";
import { convertCurrency, FX_FEE_PERCENT } from "./currency";

/** Strona transakcji: kupno albo sprzedaż. */
export type TradeSide = "BUY" | "SELL";

/** Spread (pełny, w %) dla instrumentów notowanych w danej walucie. */
export const ASSET_SPREAD_PERCENT_BY_CURRENCY: Record<string, number> = {
  USD: 0.15,
  EUR: 0.2,
  GBP: 0.2,
  CHF: 0.2,
  PLN: 0.3,
  CZK: 0.35,
  SEK: 0.3,
  NOK: 0.3,
  DKK: 0.3,
  CAD: 0.25,
  AUD: 0.25,
  JPY: 0.2,
  HUF: 0.4,
  TRY: 0.5,
  ILS: 0.3,
  CNY: 0.25,
  INR: 0.3,
  BRL: 0.4,
  MXN: 0.4,
  ZAR: 0.4,
};

/** Spread (%) dla walut spoza {@link ASSET_SPREAD_PERCENT_BY_CURRENCY}. */
export const DEFAULT_ASSET_SPREAD_PERCENT = 0.3;

/**
 * Spread dla waluty instrumentu.
 *
 * @param currency Kod waluty.
 * @returns Spread w %; bez waluty lub dla nieznanej — {@link DEFAULT_ASSET_SPREAD_PERCENT}.
 */
export function getAssetSpreadPercent(currency?: string | null): number {
  if (!currency) return DEFAULT_ASSET_SPREAD_PERCENT;
  const key = currency.trim().toUpperCase();
  return ASSET_SPREAD_PERCENT_BY_CURRENCY[key] ?? DEFAULT_ASSET_SPREAD_PERCENT;
}

/**
 * Czy waluty są różne (bez rozróżniania wielkości liter i spacji) — wtedy obowiązuje opłata za przewalutowanie.
 *
 * @param fromCurrency Waluta instrumentu.
 * @param toCurrency Waluta portfela.
 * @returns `true`, gdy trzeba przewalutować.
 */
export function isFxMismatch(
  fromCurrency: string,
  toCurrency: string,
): boolean {
  return fromCurrency.trim().toUpperCase() !== toCurrency.trim().toUpperCase();
}

/**
 * Oblicza ostateczną kwotę lub cenę z uwzględnieniem:
 * 1. spreadu aktywa dla waluty instrumentu (kupno: +½ spreadu, sprzedaż: −½ spreadu),
 * 2. kosztu przewalutowania ({@link FX_FEE_PERCENT}), gdy waluta instrumentu
 *    różni się od waluty portfela.
 *
 * Obligacje skarbowe zwracają kwotę bez zmian.
 *
 * @param amount Kwota lub cena przed opłatami.
 * @param side Kupno albo sprzedaż.
 * @param instrumentCurrency Waluta instrumentu (wyznacza spread).
 * @param walletCurrency Waluta portfela.
 * @param symbol Symbol (rozpoznanie obligacji).
 * @param exchange Giełda (rozpoznanie obligacji).
 * @returns Kwota po opłatach: przy kupnie wyższa, przy sprzedaży niższa.
 */
export function applyTradePricing(
  amount: number,
  side: TradeSide,
  instrumentCurrency?: string | null,
  walletCurrency?: string | null,
  symbol?: string | null,
  exchange?: string | null,
): number {
  if (isTreasuryBond(symbol, exchange)) return amount;

  const spreadPercent = getAssetSpreadPercent(instrumentCurrency);
  const halfSpread = spreadPercent / 2 / 100;
  const withSpread =
    side === "BUY" ? amount * (1 + halfSpread) : amount * (1 - halfSpread);

  if (
    instrumentCurrency &&
    walletCurrency &&
    isFxMismatch(instrumentCurrency, walletCurrency)
  ) {
    const fxRate = FX_FEE_PERCENT / 100;
    return side === "BUY"
      ? withSpread * (1 + fxRate)
      : withSpread * (1 - fxRate);
  }

  return withSpread;
}

/**
 * Alias {@link applyTradePricing} (spread + przewalutowanie).
 *
 * @param amount Kwota przed opłatami.
 * @param side Kupno albo sprzedaż.
 * @param instrumentCurrency Waluta instrumentu.
 * @param walletCurrency Waluta portfela.
 * @param symbol Symbol.
 * @param exchange Giełda.
 * @returns Kwota po opłatach.
 */
export function applyTradeFee(
  amount: number,
  side: TradeSide,
  instrumentCurrency?: string | null,
  walletCurrency?: string | null,
  symbol?: string | null,
  exchange?: string | null,
): number {
  return applyTradePricing(
    amount,
    side,
    instrumentCurrency,
    walletCurrency,
    symbol,
    exchange,
  );
}

/**
 * Dolicza (kupno) albo odlicza (sprzedaż) samą opłatę za przewalutowanie.
 *
 * @param amount Kwota.
 * @param side Kupno albo sprzedaż.
 * @param mismatched Czy waluty są różne; `false` zwraca kwotę bez zmian.
 * @returns Kwota po opłacie.
 */
export function applyFxFeeToAmount(
  amount: number,
  side: TradeSide,
  mismatched = true,
): number {
  if (!mismatched) return amount;
  const fee = amount * (FX_FEE_PERCENT / 100);
  return side === "BUY" ? amount + fee : amount - fee;
}

/**
 * Cena jednostkowa w walucie portfela, którą faktycznie zapłaci (kupno) lub
 * dostanie (sprzedaż) użytkownik: przeliczenie kursem + spread + przewalutowanie.
 *
 * @param price Cena w walucie instrumentu.
 * @param fromCurrency Waluta instrumentu.
 * @param toCurrency Waluta portfela.
 * @param rates Kursy walut względem PLN.
 * @param side Kupno albo sprzedaż.
 * @param symbol Symbol.
 * @param exchange Giełda.
 * @returns Cena w walucie portfela po opłatach.
 */
export function getEffectiveUnitPrice(
  price: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number>,
  side: TradeSide,
  symbol?: string | null,
  exchange?: string | null,
): number {
  const converted = convertCurrency(price, fromCurrency, toCurrency, rates);
  return applyTradePricing(
    converted,
    side,
    fromCurrency,
    toCurrency,
    symbol,
    exchange,
  );
}
