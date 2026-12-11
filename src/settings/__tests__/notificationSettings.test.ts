import { describe, expect, it } from "@jest/globals";

import { NOTIFICATION_GROUPS } from "../../notificationBus";
import {
  DEFAULT_NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_OPTIONS,
  isNotificationAllowed,
  type NotificationCategories,
} from "../notificationSettings";

/** Kategorie z wyłączoną jedną wybraną kategorią. */
function withoutCategory(
  key: keyof NotificationCategories,
): NotificationCategories {
  return { ...DEFAULT_NOTIFICATION_CATEGORIES, [key]: false };
}

describe("NOTIFICATION_CATEGORY_OPTIONS", () => {
  it("oznacza niezaimplementowane kategorie jako niedostępne", () => {
    const unavailable = NOTIFICATION_CATEGORY_OPTIONS.filter(
      (option) => !option.available,
    ).map((option) => option.key);

    expect(unavailable).toEqual(["reminders"]);
  });
});

describe("isNotificationAllowed", () => {
  it("wyłącza wszystkie powiadomienia po wyłączeniu głównego przełącznika", () => {
    for (const group of Object.values(NOTIFICATION_GROUPS)) {
      expect(
        isNotificationAllowed(
          group,
          false,
          DEFAULT_NOTIFICATION_CATEGORIES,
        ),
      ).toBe(false);
    }
  });

  it("domyślnie pokazuje wszystkie powiadomienia", () => {
    for (const group of Object.values(NOTIFICATION_GROUPS)) {
      expect(
        isNotificationAllowed(group, true, DEFAULT_NOTIFICATION_CATEGORIES),
      ).toBe(true);
    }
  });

  it.each([
    [NOTIFICATION_GROUPS.portfolio, "portfolio"],
    [NOTIFICATION_GROUPS.transactions, "transactions"],
    [NOTIFICATION_GROUPS.newsFeed, "news"],
    [NOTIFICATION_GROUPS.marketChart, "market"],
    [NOTIFICATION_GROUPS.marketSearch, "market"],
    [NOTIFICATION_GROUPS.marketTrends, "market"],
    [NOTIFICATION_GROUPS.marketFinancials, "market"],
    [NOTIFICATION_GROUPS.marketEarnings, "market"],
    [NOTIFICATION_GROUPS.marketQuotes, "market"],
  ] as const)("grupę %s kontroluje kategoria %s", (group, key) => {
    expect(
      isNotificationAllowed(group, true, withoutCategory(key)),
    ).toBe(false);
  });

  it("nie ukrywa powiadomień systemowych po wyłączeniu kategorii", () => {
    for (const group of [
      NOTIFICATION_GROUPS.account,
      NOTIFICATION_GROUPS.appearance,
    ]) {
      expect(
        isNotificationAllowed(
          group,
          true,
          withoutCategory("portfolio"),
        ),
      ).toBe(true);
    }
  });
});
