import { beforeEach, describe, expect, it, jest } from "@jest/globals";

import type { AppNotification } from "../notificationBus";

type Bus = typeof import("../notificationBus");

// Szyna trzyma stan modułu (kolejkę i subskrybentów) — każdy test dostaje
// świeżą kopię, żeby kolejność testów nie miała znaczenia.
let bus: Bus;

beforeEach(() => {
  jest.isolateModules(() => {
    bus = jest.requireActual<Bus>("../notificationBus");
  });
});

const item = (
  id: string,
  category: string,
  title = `Tytuł ${id}`,
  message?: string,
): AppNotification => ({
  id,
  title,
  message,
  category,
  variant: "info",
  duration: 7000,
});

const ids = (queue: AppNotification[]) => queue.map((entry) => entry.id);

describe("resolveNotificationCategory", () => {
  it("używa jawnej grupy po przycięciu", () => {
    expect(bus.resolveNotificationCategory("Błąd", " news-feed ")).toBe(
      "news-feed",
    );
  });

  it("bez grupy wyznacza ją z tytułu", () => {
    expect(bus.resolveNotificationCategory("  Brak   Newsów ")).toBe(
      "brak newsów",
    );
    expect(bus.resolveNotificationCategory("Błąd", "   ")).toBe("błąd");
  });
});

describe("mergeNotificationQueue", () => {
  it("dodaje nowe powiadomienie na koniec, nie zmieniając wejścia", () => {
    const queue = [item("1", "a")];
    const next = bus.mergeNotificationQueue(queue, item("2", "b"));
    expect(ids(next)).toEqual(["1", "2"]);
    expect(ids(queue)).toEqual(["1"]);
  });

  it("ignoruje duplikat (ta sama grupa, tytuł i treść)", () => {
    const queue = [item("1", "a", "Błąd", "treść")];
    const next = bus.mergeNotificationQueue(
      queue,
      item("2", "a", "Błąd", "treść"),
    );
    expect(next).toBe(queue);
  });

  it("zastępuje czekające powiadomienie z tej samej grupy w tym samym miejscu", () => {
    const queue = [item("1", "x"), item("2", "a"), item("3", "b")];
    const next = bus.mergeNotificationQueue(queue, item("4", "a"));
    expect(ids(next)).toEqual(["1", "4", "3"]);
  });

  it("nie zastępuje powiadomienia, które jest właśnie wyświetlane", () => {
    const queue = [item("1", "a")];
    const next = bus.mergeNotificationQueue(queue, item("2", "a"));
    expect(ids(next)).toEqual(["1", "2"]);
  });

  it("przy pełnej kolejce usuwa najstarsze czekające, a widoczne zostawia", () => {
    const queue = ["1", "2", "3", "4", "5"].map((id) => item(id, `g${id}`));
    const next = bus.mergeNotificationQueue(queue, item("6", "g6"));
    expect(ids(next)).toEqual(["1", "3", "4", "5", "6"]);
  });
});

describe("notify / subscribeToNotifications", () => {
  it("uzupełnia wartości domyślne i nadaje kolejne identyfikatory", () => {
    const first = bus.notify({ title: "Zapisano" });
    const second = bus.notify({
      title: "Błąd",
      variant: "error",
      duration: 1000,
      category: bus.NOTIFICATION_GROUPS.portfolio,
    });

    expect(first).toMatchObject({
      title: "Zapisano",
      variant: "info",
      duration: 7000,
      category: "zapisano",
    });
    expect(second).toMatchObject({
      variant: "error",
      duration: 1000,
      category: "portfolio",
    });
    expect(first.id).not.toBe(second.id);
  });

  it("przekazuje powiadomienia wszystkim subskrybentom", () => {
    const a = jest.fn();
    const b = jest.fn();
    bus.subscribeToNotifications(a);
    bus.subscribeToNotifications(b);

    const sent = bus.notify({ title: "Kurs zaktualizowany" });

    expect(a).toHaveBeenCalledWith(sent);
    expect(b).toHaveBeenCalledWith(sent);
  });

  it("po wyrejestrowaniu nie wysyła już powiadomień", () => {
    const listener = jest.fn();
    const unsubscribe = bus.subscribeToNotifications(listener);
    unsubscribe();

    bus.notify({ title: "Po wyrejestrowaniu" });

    expect(listener).not.toHaveBeenCalled();
  });

  it("powiadomienia sprzed subskrypcji trafiają do pierwszego subskrybenta", () => {
    bus.notify({ title: "Start 1" });
    bus.notify({ title: "Start 2" });
    // Duplikat nie powinien trafić do kolejki drugi raz.
    bus.notify({ title: "Start 2" });

    const first = jest.fn<(notification: AppNotification) => void>();
    bus.subscribeToNotifications(first);
    expect(first.mock.calls.map(([sent]) => sent.title)).toEqual([
      "Start 1",
      "Start 2",
    ]);

    // Kolejka jest czyszczona — kolejny subskrybent jej nie dostaje.
    const second = jest.fn();
    bus.subscribeToNotifications(second);
    expect(second).not.toHaveBeenCalled();
  });
});
