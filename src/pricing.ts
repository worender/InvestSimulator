import { isTreasuryBond } from "./bonds";
import { convertCurrency, FX_FEE_PERCENT } from "./currency";

export type TradeSide = "BUY" | "SELL";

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

export const DEFAULT_ASSET_SPREAD_PERCENT = 0.3;

export function getAssetSpreadPercent(currency?: string | null): number {
  if (!currency) return DEFAULT_ASSET_SPREAD_PERCENT;
  const key = currency.trim().toUpperCase();
  return ASSET_SPREAD_PERCENT_BY_CURRENCY[key] ?? DEFAULT_ASSET_SPREAD_PERCENT;
}

export function isFxMismatch(
  fromCurrency: string,
  toCurrency: string,
): boolean {
  return fromCurrency.trim().toUpperCase() !== toCurrency.trim().toUpperCase();
}

/**
 * Oblicza ostateczną kwotę lub cenę z uwzględnieniem:
 * 1. Spreadu aktywa dla danej waluty (BUY: +halfSpread, SELL: -halfSpread)
 * 2. Dodatkowego kosztu przewalutowania (stała FX_FEE_PERCENT), gdy waluta instrumentu różni się od waluty portfela.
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

export function applyFxFeeToAmount(
  amount: number,
  side: TradeSide,
  mismatched = true,
): number {
  if (!mismatched) return amount;
  const fee = amount * (FX_FEE_PERCENT / 100);
  return side === "BUY" ? amount + fee : amount - fee;
}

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
