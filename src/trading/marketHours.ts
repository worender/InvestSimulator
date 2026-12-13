/**
 * Godziny notowań giełd: harmonogram dla instrumentu, sprawdzanie, czy rynek
 * jest otwarty, i najbliższe otwarcie.
 *
 * Harmonogram jest wybierany z kodu giełdy, symbolu i typu notowania Yahoo
 * ({@link getMarketSchedule}). Godziny liczone są w strefie czasowej giełdy
 * (`Intl.DateTimeFormat`), więc zmiana czasu letniego jest uwzględniona.
 * Święta giełdowe nie są uwzględniane. Nieznana giełda → GPW (Warszawa).
 *
 * @module src/trading/marketHours
 */
import { isTreasuryBond } from "../bonds";

/**
 * Rodzaj sesji:
 * - `regular` — dni robocze w godzinach otwarcia,
 * - `weekdays` — całe dni robocze,
 * - `always` — całą dobę (krypto, obligacje),
 * - `futures` — od niedzieli (otwarcie) do piątku (zamknięcie) bez przerwy (kontrakty, indeksy, waluty).
 */
export type MarketSessionKind = "regular" | "weekdays" | "always" | "futures";

/** Godziny sesji giełdy w jej strefie czasowej. */
export interface MarketSchedule {
  /** Strefa czasowa IANA, np. `Europe/Warsaw`. */
  timeZone: string;
  /** Godzina otwarcia (czas lokalny giełdy). */
  openHour: number;
  openMinute: number;
  /** Godzina zamknięcia (czas lokalny giełdy). */
  closeHour: number;
  closeMinute: number;
  kind: MarketSessionKind;
}

/** Składniki daty w strefie czasowej giełdy (`weekday`: 0 = niedziela). */
interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

const WARSAW: MarketSchedule = {
  timeZone: "Europe/Warsaw",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 0,
  kind: "regular",
};

const NEW_YORK: MarketSchedule = {
  timeZone: "America/New_York",
  openHour: 9,
  openMinute: 30,
  closeHour: 16,
  closeMinute: 0,
  kind: "regular",
};

const LONDON: MarketSchedule = {
  timeZone: "Europe/London",
  openHour: 8,
  openMinute: 0,
  closeHour: 16,
  closeMinute: 30,
  kind: "regular",
};

const PARIS: MarketSchedule = {
  timeZone: "Europe/Paris",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 30,
  kind: "regular",
};

const FRANKFURT: MarketSchedule = {
  timeZone: "Europe/Berlin",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 30,
  kind: "regular",
};

const ZURICH: MarketSchedule = {
  timeZone: "Europe/Zurich",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 30,
  kind: "regular",
};

const TOKYO: MarketSchedule = {
  timeZone: "Asia/Tokyo",
  openHour: 9,
  openMinute: 0,
  closeHour: 15,
  closeMinute: 0,
  kind: "regular",
};

const HONG_KONG: MarketSchedule = {
  timeZone: "Asia/Hong_Kong",
  openHour: 9,
  openMinute: 30,
  closeHour: 16,
  closeMinute: 0,
  kind: "regular",
};

const TORONTO: MarketSchedule = {
  timeZone: "America/Toronto",
  openHour: 9,
  openMinute: 30,
  closeHour: 16,
  closeMinute: 0,
  kind: "regular",
};

const SYDNEY: MarketSchedule = {
  timeZone: "Australia/Sydney",
  openHour: 10,
  openMinute: 0,
  closeHour: 16,
  closeMinute: 0,
  kind: "regular",
};

const STOCKHOLM: MarketSchedule = {
  timeZone: "Europe/Stockholm",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 30,
  kind: "regular",
};

const OSLO: MarketSchedule = {
  timeZone: "Europe/Oslo",
  openHour: 9,
  openMinute: 0,
  closeHour: 16,
  closeMinute: 30,
  kind: "regular",
};

const COPENHAGEN: MarketSchedule = {
  timeZone: "Europe/Copenhagen",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 0,
  kind: "regular",
};

const HELSINKI: MarketSchedule = {
  timeZone: "Europe/Helsinki",
  openHour: 10,
  openMinute: 0,
  closeHour: 18,
  closeMinute: 30,
  kind: "regular",
};

const VIENNA: MarketSchedule = {
  timeZone: "Europe/Vienna",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 30,
  kind: "regular",
};

const BUDAPEST: MarketSchedule = {
  timeZone: "Europe/Budapest",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 0,
  kind: "regular",
};

const ISTANBUL: MarketSchedule = {
  timeZone: "Europe/Istanbul",
  openHour: 10,
  openMinute: 0,
  closeHour: 18,
  closeMinute: 0,
  kind: "regular",
};

const TEL_AVIV: MarketSchedule = {
  timeZone: "Asia/Jerusalem",
  openHour: 10,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 30,
  kind: "regular",
};

const PRAGUE: MarketSchedule = {
  timeZone: "Europe/Prague",
  openHour: 9,
  openMinute: 0,
  closeHour: 16,
  closeMinute: 20,
  kind: "regular",
};

const SHANGHAI: MarketSchedule = {
  timeZone: "Asia/Shanghai",
  openHour: 9,
  openMinute: 30,
  closeHour: 15,
  closeMinute: 0,
  kind: "regular",
};

const MUMBAI: MarketSchedule = {
  timeZone: "Asia/Kolkata",
  openHour: 9,
  openMinute: 15,
  closeHour: 15,
  closeMinute: 30,
  kind: "regular",
};

const JOHANNESBURG: MarketSchedule = {
  timeZone: "Africa/Johannesburg",
  openHour: 9,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 0,
  kind: "regular",
};

const SAO_PAULO: MarketSchedule = {
  timeZone: "America/Sao_Paulo",
  openHour: 10,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 0,
  kind: "regular",
};

const MEXICO_CITY: MarketSchedule = {
  timeZone: "America/Mexico_City",
  openHour: 8,
  openMinute: 30,
  closeHour: 15,
  closeMinute: 0,
  kind: "regular",
};

/** Rynek otwarty zawsze: kryptowaluty i obligacje skarbowe. */
const ALWAYS: MarketSchedule = {
  timeZone: "UTC",
  openHour: 0,
  openMinute: 0,
  closeHour: 23,
  closeMinute: 59,
  kind: "always",
};

/** Kontrakty, indeksy i waluty: od niedzieli 18:00 do piątku 17:00 czasu nowojorskiego. */
const FUTURES: MarketSchedule = {
  timeZone: "America/New_York",
  openHour: 18,
  openMinute: 0,
  closeHour: 17,
  closeMinute: 0,
  kind: "futures",
};

/** Harmonogram po kodzie giełdy (słowie z pola `exchange`), np. `GPW`, `NMS`. */
const TOKEN_SCHEDULES: Record<string, MarketSchedule> = {
  WARSAW: WARSAW,
  GPW: WARSAW,
  WSE: WARSAW,
  WAR: WARSAW,
  NASDAQ: NEW_YORK,
  NASDAQGS: NEW_YORK,
  NASDAQCM: NEW_YORK,
  NASDAQGM: NEW_YORK,
  NYSE: NEW_YORK,
  NYQ: NEW_YORK,
  NMS: NEW_YORK,
  NGM: NEW_YORK,
  NCM: NEW_YORK,
  ASE: NEW_YORK,
  PCX: NEW_YORK,
  BATS: NEW_YORK,
  US: NEW_YORK,
  LSE: LONDON,
  LONDON: LONDON,
  EURONEXT: PARIS,
  PARIS: PARIS,
  PAR: PARIS,
  AMSTERDAM: PARIS,
  AMS: PARIS,
  BRUSSELS: PARIS,
  BRU: PARIS,
  LISBON: PARIS,
  LIS: PARIS,
  MILAN: PARIS,
  MIL: PARIS,
  MADRID: PARIS,
  MCE: PARIS,
  MAD: PARIS,
  XETRA: FRANKFURT,
  FRANKFURT: FRANKFURT,
  GER: FRANKFURT,
  FRA: FRANKFURT,
  SIX: ZURICH,
  SWISS: ZURICH,
  ZURICH: ZURICH,
  SW: ZURICH,
  TOKYO: TOKYO,
  TYO: TOKYO,
  HONGKONG: HONG_KONG,
  HKG: HONG_KONG,
  TORONTO: TORONTO,
  TOR: TORONTO,
  TSX: TORONTO,
  VAN: TORONTO,
  ASX: SYDNEY,
  SYDNEY: SYDNEY,
  AUSTRALIA: SYDNEY,
  STOCKHOLM: STOCKHOLM,
  STO: STOCKHOLM,
  OSLO: OSLO,
  OSL: OSLO,
  COPENHAGEN: COPENHAGEN,
  CPH: COPENHAGEN,
  COP: COPENHAGEN,
  HELSINKI: HELSINKI,
  HEL: HELSINKI,
  VIENNA: VIENNA,
  VIE: VIENNA,
  BUDAPEST: BUDAPEST,
  BUD: BUDAPEST,
  ISTANBUL: ISTANBUL,
  IST: ISTANBUL,
  TELAVIV: TEL_AVIV,
  TLV: TEL_AVIV,
  PRAGUE: PRAGUE,
  PRG: PRAGUE,
  XPRA: PRAGUE,
  SHANGHAI: SHANGHAI,
  SHA: SHANGHAI,
  SHH: SHANGHAI,
  SHENZHEN: SHANGHAI,
  SZ: SHANGHAI,
  INDIA: MUMBAI,
  NSI: MUMBAI,
  BSE: MUMBAI,
  NSE: MUMBAI,
  JOHANNESBURG: JOHANNESBURG,
  JNB: JOHANNESBURG,
  SAOPAULO: SAO_PAULO,
  SAO: SAO_PAULO,
  MEXICO: MEXICO_CITY,
  MEX: MEXICO_CITY,
};

/** Harmonogram po pełnej nazwie giełdy, gdy kod nie pasuje do {@link TOKEN_SCHEDULES}. */
const PHRASE_SCHEDULES: [string, MarketSchedule][] = [
  ["WARSAW STOCK EXCHANGE", WARSAW],
  ["NEW YORK STOCK EXCHANGE", NEW_YORK],
  ["LONDON STOCK EXCHANGE", LONDON],
  ["EURONEXT", PARIS],
  ["XETRA", FRANKFURT],
  ["FRANKFURT STOCK EXCHANGE", FRANKFURT],
  ["SIX SWISS EXCHANGE", ZURICH],
  ["TOKYO STOCK EXCHANGE", TOKYO],
  ["HONG KONG EXCHANGE", HONG_KONG],
  ["TORONTO STOCK EXCHANGE", TORONTO],
  ["AUSTRALIAN SECURITIES EXCHANGE", SYDNEY],
  ["STOCKHOLM STOCK EXCHANGE", STOCKHOLM],
  ["OSLO BORS", OSLO],
  ["COPENHAGEN STOCK EXCHANGE", COPENHAGEN],
  ["NASDAQ OMX HELSINKI", HELSINKI],
  ["WIENER BORSE", VIENNA],
  ["BUDAPEST STOCK EXCHANGE", BUDAPEST],
  ["BORSA ISTANBUL", ISTANBUL],
  ["TEL AVIV STOCK EXCHANGE", TEL_AVIV],
  ["PRAGUE STOCK EXCHANGE", PRAGUE],
  ["SHANGHAI STOCK EXCHANGE", SHANGHAI],
  ["SHENZHEN STOCK EXCHANGE", SHANGHAI],
  ["NATIONAL STOCK EXCHANGE OF INDIA", MUMBAI],
  ["BOMBAY STOCK EXCHANGE", MUMBAI],
  ["JOHANNESBURG STOCK EXCHANGE", JOHANNESBURG],
  ["B3", SAO_PAULO],
  ["BOLSA MEXICANA", MEXICO_CITY],
];

/** Formatery dat dla stref czasowych — tworzenie `Intl.DateTimeFormat` jest kosztowne. */
const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Numer dnia tygodnia (0 = niedziela) dla skrótów z `Intl.DateTimeFormat`. */
const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/**
 * Formater dat dla strefy czasowej (z pamięci podręcznej).
 *
 * @param timeZone Strefa IANA.
 * @returns Formater zwracający rok, miesiąc, dzień, godzinę i dzień tygodnia.
 */
function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

/**
 * Rozkłada chwilę na składniki daty w strefie giełdy.
 *
 * @param timestamp Czas (ms).
 * @param timeZone Strefa IANA.
 * @returns Rok, miesiąc, dzień, godzina, minuta, sekunda i dzień tygodnia.
 */
function getZonedParts(timestamp: number, timeZone: string): ZonedParts {
  const parts = getFormatter(timeZone).formatToParts(new Date(timestamp));
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
    weekday: values.weekday ? (WEEKDAY_INDEX[values.weekday] ?? 0) : 0,
  };
}

/**
 * Zamienia czas lokalny w strefie giełdy na chwilę UTC (ms). Przesunięcie
 * strefy jest dobierane iteracyjnie, więc działa także w dniach zmiany czasu.
 *
 * @param year Rok.
 * @param month Miesiąc (1–12).
 * @param day Dzień miesiąca.
 * @param hour Godzina.
 * @param minute Minuta.
 * @param timeZone Strefa IANA.
 * @returns Czas w ms.
 */
function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): number {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let timestamp = targetAsUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = getZonedParts(timestamp, timeZone);
    const localAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    );
    const offset = localAsUtc - timestamp;
    const next = targetAsUtc - offset;
    if (next === timestamp) break;
    timestamp = next;
  }
  return timestamp;
}

/**
 * Czy dzień tygodnia jest roboczy (poniedziałek–piątek).
 *
 * @param weekday 0 = niedziela … 6 = sobota.
 * @returns `true` dla dni roboczych.
 */
function isWeekday(weekday: number): boolean {
  return weekday >= 1 && weekday <= 5;
}

/**
 * Północ najbliższego dnia roboczego po danym dniu (w strefie giełdy).
 *
 * @param parts Bieżąca data w strefie giełdy.
 * @param schedule Harmonogram (strefa czasowa).
 * @returns Czas w ms.
 */
function nextWeekdayMidnight(
  parts: ZonedParts,
  schedule: MarketSchedule,
): number {
  for (let offset = 1; offset <= 7; offset += 1) {
    const weekday = (parts.weekday + offset) % 7;
    if (!isWeekday(weekday)) continue;
    const date = new Date(
      Date.UTC(parts.year, parts.month - 1, parts.day + offset),
    );
    return zonedTimeToUtc(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
      0,
      0,
      schedule.timeZone,
    );
  }
  return Date.now();
}

/**
 * Wybiera harmonogram sesji dla instrumentu: obligacje i krypto → całą dobę,
 * kontrakty, indeksy i waluty → {@link MarketSessionKind | futures}, w pozostałych
 * przypadkach giełda po kodzie albo nazwie; nieznana → GPW.
 *
 * @param exchange Kod lub nazwa giełdy.
 * @param symbol Symbol (np. `BTC-USD`, `^GSPC`, `GC=F`).
 * @param quoteType Typ notowania Yahoo (np. `CRYPTOCURRENCY`, `INDEX`).
 * @returns Harmonogram.
 */
export function getMarketSchedule(
  exchange?: string | null,
  symbol?: string,
  quoteType?: string | null,
): MarketSchedule {
  const normalizedExchange = (exchange ?? "").trim().toUpperCase();
  const normalizedQuoteType = (quoteType ?? "").trim().toUpperCase();
  const normalizedSymbol = (symbol ?? "").trim().toUpperCase();
  const tokens = normalizedExchange.split(/[^A-Z0-9]+/).filter(Boolean);

  if (normalizedQuoteType === "BOND" || isTreasuryBond(symbol, exchange)) {
    return ALWAYS;
  }

  if (
    normalizedQuoteType === "CRYPTOCURRENCY" ||
    normalizedSymbol.endsWith("-USD") ||
    tokens.includes("CCC") ||
    tokens.includes("CRYPTO")
  ) {
    return ALWAYS;
  }

  if (
    normalizedQuoteType === "INDEX" ||
    normalizedQuoteType === "FUTURE" ||
    normalizedQuoteType === "CURRENCY" ||
    normalizedSymbol.startsWith("^") ||
    normalizedSymbol.endsWith("=F") ||
    normalizedSymbol.endsWith("=X") ||
    tokens.includes("FOREX") ||
    tokens.includes("COMEX") ||
    tokens.includes("NYMEX") ||
    tokens.includes("CME") ||
    tokens.includes("CBOT") ||
    tokens.includes("INDEX")
  ) {
    return FUTURES;
  }

  for (const token of tokens) {
    const schedule = TOKEN_SCHEDULES[token];
    if (schedule) return schedule;
  }

  for (const [phrase, schedule] of PHRASE_SCHEDULES) {
    if (normalizedExchange.includes(phrase)) return schedule;
  }

  return WARSAW;
}

/**
 * Dla rynków ciągłych (krypto, obligacje) i futures harmonogram jest
 * źródłem prawdy.
 */
export function isScheduleAuthoritative(schedule: MarketSchedule): boolean {
  return schedule.kind === "always" || schedule.kind === "futures";
}

/**
 * Czy rynek jest otwarty w danej chwili (bez świąt giełdowych).
 *
 * @param timestamp Czas (ms).
 * @param schedule Harmonogram.
 * @returns `true`, gdy trwa sesja.
 */
export function isMarketOpenAt(
  timestamp: number,
  schedule: MarketSchedule,
): boolean {
  if (schedule.kind === "always") return true;
  const parts = getZonedParts(timestamp, schedule.timeZone);

  if (schedule.kind === "futures") {
    const currentMinutes = parts.hour * 60 + parts.minute;
    const openMinutes = schedule.openHour * 60 + schedule.openMinute;
    const closeMinutes = schedule.closeHour * 60 + schedule.closeMinute;
    if (parts.weekday === 0) return currentMinutes >= openMinutes;
    if (parts.weekday === 6) return false;
    if (parts.weekday === 5) return currentMinutes < closeMinutes;
    return true;
  }

  if (!isWeekday(parts.weekday)) return false;
  if (schedule.kind === "weekdays") return true;
  const currentMinutes = parts.hour * 60 + parts.minute;
  const openMinutes = schedule.openHour * 60 + schedule.openMinute;
  const closeMinutes = schedule.closeHour * 60 + schedule.closeMinute;
  return currentMinutes >= openMinutes && currentMinutes < closeMinutes;
}

/**
 * Najbliższe otwarcie rynku od danej chwili. Gdy rynek jest otwarty,
 * zwraca tę samą chwilę.
 *
 * @param timestamp Czas (ms).
 * @param schedule Harmonogram.
 * @returns Czas otwarcia (ms).
 */
export function resolveNextMarketOpen(
  timestamp: number,
  schedule: MarketSchedule,
): number {
  if (schedule.kind === "always") return timestamp;

  const parts = getZonedParts(timestamp, schedule.timeZone);

  if (schedule.kind === "futures") {
    if (isMarketOpenAt(timestamp, schedule)) return timestamp;

    // Rynek jest zamknięty tylko w weekend, więc najbliższe otwarcie to
    // najbliższa niedziela o godzinie otwarcia.
    for (let offset = 0; offset <= 7; offset += 1) {
      if ((parts.weekday + offset) % 7 !== 0) continue;
      const date = new Date(
        Date.UTC(parts.year, parts.month - 1, parts.day + offset),
      );
      const open = zonedTimeToUtc(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        date.getUTCDate(),
        schedule.openHour,
        schedule.openMinute,
        schedule.timeZone,
      );
      if (open > timestamp) return open;
    }

    return timestamp + 7 * 24 * 60 * 60 * 1000;
  }

  if (schedule.kind === "weekdays") {
    if (isWeekday(parts.weekday)) return timestamp;
    return nextWeekdayMidnight(parts, schedule);
  }

  const currentMinutes = parts.hour * 60 + parts.minute;
  const openMinutes = schedule.openHour * 60 + schedule.openMinute;
  const closeMinutes = schedule.closeHour * 60 + schedule.closeMinute;
  if (
    isWeekday(parts.weekday) &&
    currentMinutes >= openMinutes &&
    currentMinutes < closeMinutes
  ) {
    return timestamp;
  }

  for (let offset = 0; offset <= 14; offset += 1) {
    const weekday = (parts.weekday + offset) % 7;
    if (!isWeekday(weekday)) continue;
    const date = new Date(
      Date.UTC(parts.year, parts.month - 1, parts.day + offset),
    );
    const open = zonedTimeToUtc(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
      schedule.openHour,
      schedule.openMinute,
      schedule.timeZone,
    );
    if (open > timestamp) return open;
  }

  return timestamp + 24 * 60 * 60 * 1000;
}

/**
 * Data i godzina w strefie czasowej giełdy instrumentu, np. „poniedziałek, 15.12.2026, 09:00”.
 *
 * @param timestamp Czas (ms).
 * @param exchange Kod giełdy.
 * @param symbol Symbol.
 * @param quoteType Typ notowania Yahoo.
 * @returns Sformatowana data.
 */
export function formatMarketDateTime(
  timestamp: number,
  exchange?: string | null,
  symbol?: string,
  quoteType?: string | null,
): string {
  const schedule = getMarketSchedule(exchange, symbol, quoteType);
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: schedule.timeZone,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}
