/**
 * Waluta instrumentu bywa mylona z giełdą, na której jest notowany.
 * Yahoo Finance zwraca ticker z sufiksem rynku (np. `PKN.WA`, `CEZ.PR`),
 * więc walutę wyznaczamy najpierw z sufiksu, potem z kodu giełdy,
 * a na końcu z jej nazwy. Dzięki temu ORLEN na GPW dostaje PLN,
 * a ten sam emitent na giełdzie praskiej CZK - bez zgadywania "USD".
 *
 * @module src/currency
 */

/** Sufiks tickera Yahoo (po kropce) -> waluta, np. `WA` (Warszawa) -> PLN. */
const CURRENCY_BY_SUFFIX: Record<string, string> = {
  WA: 'PLN',
  PR: 'CZK',
  PA: 'EUR',
  L: 'GBP',
  DE: 'EUR',
  F: 'EUR',
  SG: 'EUR',
  MU: 'EUR',
  BE: 'EUR',
  DU: 'EUR',
  HM: 'EUR',
  HA: 'EUR',
  SW: 'CHF',
  ST: 'SEK',
  OL: 'NOK',
  CO: 'DKK',
  HE: 'EUR',
  VI: 'EUR',
  LS: 'EUR',
  MC: 'EUR',
  AS: 'EUR',
  BR: 'EUR',
  MI: 'EUR',
  BD: 'HUF',
  IS: 'TRY',
  TA: 'ILS',
  TO: 'CAD',
  V: 'CAD',
  AX: 'AUD',
  HK: 'HKD',
  T: 'JPY',
  SS: 'CNY',
  SZ: 'CNY',
  NS: 'INR',
  BO: 'INR',
  JO: 'ZAR',
  SA: 'BRL',
  MX: 'MXN',
};

/** Kod giełdy (Yahoo lub własny) -> waluta, np. `GPW` -> PLN, `NMS` (NASDAQ) -> USD. */
const CURRENCY_BY_EXCHANGE: Record<string, string> = {
  GPW: 'PLN',
  WSE: 'PLN',
  WAR: 'PLN',
  PRG: 'CZK',
  XPRA: 'CZK',
  NMS: 'USD',
  NYQ: 'USD',
  NGM: 'USD',
  NCM: 'USD',
  ASE: 'USD',
  PCX: 'USD',
  BATS: 'USD',
  US: 'USD',
  PAR: 'EUR',
  EURONEXT_PARIS: 'EUR',
  LSE: 'GBP',
  GER: 'EUR',
  XETRA: 'EUR',
  FRA: 'EUR',
  MIL: 'EUR',
  AMS: 'EUR',
  BRU: 'EUR',
  MCE: 'EUR',
  MAD: 'EUR',
  VIE: 'EUR',
  LIS: 'EUR',
  HEL: 'EUR',
  STO: 'SEK',
  OSL: 'NOK',
  CPH: 'DKK',
  COP: 'DKK',
  BUD: 'HUF',
  IST: 'TRY',
  TLV: 'ILS',
  TOR: 'CAD',
  VAN: 'CAD',
  ASX: 'AUD',
  HKG: 'HKD',
  TYO: 'JPY',
  SHA: 'CNY',
  SHH: 'CNY',
  NSI: 'INR',
  BSE: 'INR',
  JNB: 'ZAR',
  SAO: 'BRL',
  MEX: 'MXN',
};

/** Fragment nazwy giełdy (małe litery) -> waluta. */
const CURRENCY_BY_EXCHANGE_NAME: [string, string][] = [
  ['warsaw', 'PLN'],
  ['gpw', 'PLN'],
  ['prague', 'CZK'],
  ['praha', 'CZK'],
  ['london', 'GBP'],
  ['euronext', 'EUR'],
  ['paris', 'EUR'],
  ['amsterdam', 'EUR'],
  ['brussels', 'EUR'],
  ['milan', 'EUR'],
  ['madrid', 'EUR'],
  ['lisbon', 'EUR'],
  ['vienna', 'EUR'],
  ['helsinki', 'EUR'],
  ['xetra', 'EUR'],
  ['frankfurt', 'EUR'],
  ['stockholm', 'SEK'],
  ['oslo', 'NOK'],
  ['copenhagen', 'DKK'],
  ['budapest', 'HUF'],
  ['istanbul', 'TRY'],
  ['tel aviv', 'ILS'],
  ['toronto', 'CAD'],
  ['canada', 'CAD'],
  ['australia', 'AUD'],
  ['hong kong', 'HKD'],
  ['tokyo', 'JPY'],
  ['shanghai', 'CNY'],
  ['shenzhen', 'CNY'],
  ['india', 'INR'],
  ['johannesburg', 'ZAR'],
  ['sao paulo', 'BRL'],
  ['mexico', 'MXN'],
  ['nasdaq', 'USD'],
  ['nyse', 'USD'],
  ['new york', 'USD'],
];

/** Kod waluty ISO 4217 -> symbol do wyświetlania, np. `PLN` -> `zł`. */
const CURRENCY_SYMBOLS: Record<string, string> = {
  PLN: 'zł',
  EUR: '€',
  USD: '$',
  GBP: '£',
  CHF: 'CHF',
  CZK: 'Kč',
  SEK: 'kr',
  NOK: 'kr',
  DKK: 'kr',
  HUF: 'Ft',
  JPY: '¥',
  CNY: '¥',
  CAD: 'C$',
  AUD: 'A$',
  HKD: 'HK$',
  INR: '₹',
  ZAR: 'R',
  BRL: 'R$',
  MXN: 'MX$',
  TRY: '₺',
  ILS: '₪',
};

/** Dane instrumentu potrzebne do wyznaczenia waluty; każde pole jest opcjonalne. */
export type InstrumentCurrencyInput = {
  /** Ticker, np. `"PKN.WA"`. */
  symbol?: string;
  /** Kod giełdy, np. `"GPW"` lub `"NMS"`. */
  exchange?: string;
  /** Pełna nazwa giełdy, np. `"Warszawa GPW"`. */
  exchangeName?: string;
};

/**
 * Wyznacza walutę instrumentu giełdowego na podstawie symbolu, giełdy i nazwy giełdy.
 *
 * Kolejność sprawdzania (wygrywa pierwsze trafienie):
 * 1. sufiks tickera po ostatniej kropce (`CURRENCY_BY_SUFFIX`),
 * 2. kod giełdy (`CURRENCY_BY_EXCHANGE`),
 * 3. fragment nazwy giełdy (`CURRENCY_BY_EXCHANGE_NAME`),
 * 4. w ostateczności `"USD"`.
 *
 * Wielkość liter i spacje na brzegach nie mają znaczenia.
 *
 * @param input Dane instrumentu.
 * @param input.symbol Ticker.
 * @param input.exchange Kod giełdy.
 * @param input.exchangeName Nazwa giełdy.
 * @returns Kod waluty ISO 4217.
 *
 * @example
 * resolveCurrency({ symbol: "PKN.WA" });                    // "PLN"
 * resolveCurrency({ symbol: "CEZ.PR" });                    // "CZK"
 * resolveCurrency({ symbol: "CDR", exchange: "GPW" });      // "PLN"
 * resolveCurrency({ symbol: "X", exchangeName: "Tokyo" });  // "JPY"
 * resolveCurrency({ symbol: "AAPL" });                      // "USD"
 */
export function resolveCurrency({ symbol, exchange, exchangeName }: InstrumentCurrencyInput): string {
  const ticker = (symbol ?? '').trim().toUpperCase();
  const suffix = ticker.includes('.') ? ticker.split('.').pop() ?? '' : '';
  if (suffix && CURRENCY_BY_SUFFIX[suffix]) return CURRENCY_BY_SUFFIX[suffix];

  const exchangeCode = (exchange ?? '').trim().toUpperCase();
  if (CURRENCY_BY_EXCHANGE[exchangeCode]) return CURRENCY_BY_EXCHANGE[exchangeCode];

  const exchangeLabel = (exchangeName ?? '').trim().toLowerCase();
  for (const [fragment, currency] of CURRENCY_BY_EXCHANGE_NAME) {
    if (exchangeLabel.includes(fragment)) return currency;
  }

  return 'USD';
}

/**
 * Zwraca symbol waluty na podstawie jej kodu.
 *
 * @param value Kod waluty (wielkość liter nie ma znaczenia).
 * @returns Symbol waluty; pusty tekst dla braku wartości; nieznany kod jest
 * zwracany bez zmian.
 *
 * @example
 * currencySymbol("PLN"); // "zł"
 * currencySymbol("usd"); // "$"
 * currencySymbol("SAR"); // "SAR"
 */
export function currencySymbol(value?: string): string {
  if (!value) return '';
  const key = value.trim().toUpperCase();
  return CURRENCY_SYMBOLS[key] ?? value;
}

/** Opłata za przewalutowanie (%) przy transakcji w walucie innej niż waluta portfela. */
export const FX_FEE_PERCENT = 1.44;

/**
 * Zaokrągla kwotę do groszy (z poprawką na błędy zmiennoprzecinkowe, bez `-0`).
 *
 * @param value Kwota.
 * @returns Kwota z 2 miejscami po przecinku; dla wartości nieskończonych lub NaN — 0.
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + 1e-9) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Przelicza kwotę między walutami przez kursy względem wspólnej waluty bazowej.
 *
 * @param value Kwota w walucie źródłowej.
 * @param fromCurrency Waluta źródłowa.
 * @param toCurrency Waluta docelowa.
 * @param rates Kursy: ile waluty bazowej za 1 jednostkę danej waluty; brakujący kurs = 1.
 * @returns Kwota w walucie docelowej; przy zerowym kursie — bez zmian.
 */
export function convertCurrency(
  value: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number>,
): number {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();
  if (from === to) return value;
  const fromRate = rates[from] ?? 1;
  const toRate = rates[to] ?? 1;
  if (!fromRate || !toRate) return value;
  return (value * fromRate) / toRate;
}

/**
 * Formatuje tekst wpisywany w pole kwoty: spacje co 3 cyfry, przecinek
 * dziesiętny, najwyżej 2 miejsca po przecinku, bez zer wiodących.
 *
 * @param value Surowy tekst z pola.
 * @returns Sformatowany tekst, np. `"1234.5"` → `"1 234,5"`.
 */
export function formatAmountInput(value: string): string {
  const normalized = value.replace(/\s/g, "").replace(",", ".");
  const [rawInteger, rawDecimal] = normalized.split(".");
  const integer = rawInteger.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  const formattedInteger = integer
    ? integer.replace(/\B(?=(\d{3})+(?!\d))/g, " ")
    : "";

  if (normalized.includes(".")) {
    const decimal = rawDecimal?.replace(/\D/g, "").slice(0, 2) ?? "";
    return decimal ? `${formattedInteger || "0"},${decimal}` : `${formattedInteger || "0"},`;
  }
  return formattedInteger;
}

/**
 * Odczytuje liczbę z tekstu pola kwoty (spacje pomijane, przecinek jako kropka).
 *
 * @param value Tekst z pola.
 * @returns Liczba; dla niepoprawnego tekstu — 0.
 */
export function parseAmountInput(value: string): number {
  const normalized = value.replace(/\s/g, "").replace(",", ".");
  return Number(normalized) || 0;
}
