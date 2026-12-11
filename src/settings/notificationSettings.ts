/**
 * Kategorie powiadomień w ustawieniach.
 *
 * @module src/settings/notificationSettings
 */

import { NOTIFICATION_GROUPS } from "../notificationBus";

/** Klucz kategorii powiadomień (odpowiada kolumnie w ustawieniach powiadomień w bazie). */
export type NotificationCategoryKey =
  | "portfolio"
  | "market"
  | "news"
  | "transactions"
  | "reminders";

/** Włączenie (`true`) lub wyłączenie każdej kategorii powiadomień. */
export type NotificationCategories = Record<NotificationCategoryKey, boolean>;

/** Opcje kategorii wyświetlane na ekranie ustawień powiadomień. */
export const NOTIFICATION_CATEGORY_OPTIONS: {
  /** Klucz kategorii. */
  key: NotificationCategoryKey;
  /** Nazwa kategorii. */
  label: string;
  /** Krótki opis pod nazwą. */
  description: string;
  /** Nazwa ikony Ionicons. */
  icon:
    | "wallet-outline"
    | "trending-up-outline"
    | "newspaper-outline"
    | "swap-horizontal-outline"
    | "alarm-outline";
  // Pozawala wyłączyć niezaimplementowaną kategorię w UI
  available: boolean;
}[] = [
  {
    key: "portfolio",
    label: "Portfel",
    description: "Zmiany wartości i wyniki portfela",
    icon: "wallet-outline",
    available: true,
  },
  {
    key: "market",
    label: "Rynek",
    description: "Ważne ruchy indeksów i notowań",
    icon: "trending-up-outline",
    available: true,
  },
  {
    key: "news",
    label: "Newsy",
    description: "Nowe materiały i informacje rynkowe",
    icon: "newspaper-outline",
    available: true,
  },
  {
    key: "transactions",
    label: "Transakcje",
    description: "Realizacja zleceń kupna i sprzedaży",
    icon: "swap-horizontal-outline",
    available: true,
  },
  {
    key: "reminders",
    label: "Przypomnienia",
    description: "Cykliczne podsumowania i przypomnienia",
    icon: "alarm-outline",
    available: false,
  },
];

/** Domyślnie wszystkie kategorie są włączone. */
export const DEFAULT_NOTIFICATION_CATEGORIES: NotificationCategories = {
  portfolio: true,
  market: true,
  news: true,
  transactions: true,
  reminders: true,
};

/**
 * Przypisanie grup powiadomień do kategorii
 * ustawień. Grupy spoza mapy (np. `account` i `appearance`) są powiadomieniami
 * systemowymi — wyświetlają się niezależnie od kategorii, dopóki główny
 * przełącznik powiadomień jest włączony.
 */
const NOTIFICATION_GROUP_CATEGORIES: Partial<
  Record<string, NotificationCategoryKey>
> = {
  [NOTIFICATION_GROUPS.portfolio]: "portfolio",
  [NOTIFICATION_GROUPS.transactions]: "transactions",
  [NOTIFICATION_GROUPS.newsFeed]: "news",
  [NOTIFICATION_GROUPS.marketChart]: "market",
  [NOTIFICATION_GROUPS.marketSearch]: "market",
  [NOTIFICATION_GROUPS.marketTrends]: "market",
  [NOTIFICATION_GROUPS.marketFinancials]: "market",
  [NOTIFICATION_GROUPS.marketEarnings]: "market",
  [NOTIFICATION_GROUPS.marketQuotes]: "market",
};

/**
 * Zwraca kategorię ustawień odpowiadającą grupie powiadomienia.
 *
 * @param group Grupa powiadomienia (wartość z {@link NOTIFICATION_GROUPS}).
 * @returns Powiązana kategoria albo `null` dla powiadomień systemowych.
 */
export function getNotificationCategoryForGroup(
  group: string,
): NotificationCategoryKey | null {
  return NOTIFICATION_GROUP_CATEGORIES[group] ?? null;
}

/**
 * Sprawdza, czy powiadomienie z danej grupy powinno zostać wyświetlone.
 *
 * Główny przełącznik wyłącza wszystkie powiadomienia. Przy włączonym
 * przełączniku decyduje kategoria grupy; powiadomienia systemowe (bez
 * przypisanej kategorii) są zawsze widoczne.
 *
 * @param group Grupa powiadomienia.
 * @param enabled Czy główny przełącznik powiadomień jest włączony.
 * @param categories Włączone kategorie powiadomień.
 * @returns `true`, gdy powiadomienie można wyświetlić.
 */
export function isNotificationAllowed(
  group: string,
  enabled: boolean,
  categories: NotificationCategories,
): boolean {
  if (!enabled) return false;

  const key = getNotificationCategoryForGroup(group);
  return key === null || categories[key];
}

/**
 * Odczytuje kategorie powiadomień zapisane jako JSON.
 *
 * Brakujące klucze są włączone; pusty lub niepoprawny JSON daje wartości domyślne.
 * Obecnie nieużywana (ustawienia powiadomień są w osobnej tabeli) — zostawiona
 * dla starszego formatu zapisu.
 *
 * @param raw Tekst JSON albo `null`/`undefined`.
 * @returns Kompletny zestaw kategorii.
 */
export function parseNotificationCategories(
  raw: string | null | undefined,
): NotificationCategories {
  if (!raw) return { ...DEFAULT_NOTIFICATION_CATEGORIES };

  try {
    const parsed = JSON.parse(raw) as Partial<NotificationCategories>;
    return {
      portfolio: parsed.portfolio ?? true,
      market: parsed.market ?? true,
      news: parsed.news ?? true,
      transactions: parsed.transactions ?? true,
      reminders: parsed.reminders ?? true,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_CATEGORIES };
  }
}

/**
 * Zapisuje kategorie powiadomień jako JSON (odwrotność {@link parseNotificationCategories}).
 *
 * @param categories Kategorie.
 * @returns Tekst JSON.
 */
export function serializeNotificationCategories(
  categories: NotificationCategories,
): string {
  return JSON.stringify(categories);
}
