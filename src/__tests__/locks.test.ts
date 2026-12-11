import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

type SwipeLockModule = typeof import("../navigationSwipeLock");
type DbLockModule = typeof import("../database/dbLock");

describe("navigationSwipeLock", () => {
  let swipe: SwipeLockModule;

  beforeEach(() => {
    jest.isolateModules(() => {
      swipe = jest.requireActual<SwipeLockModule>("../navigationSwipeLock");
    });
  });

  it("domyślnie gest jest dozwolony", () => {
    expect(swipe.isNavigationSwipeLocked()).toBe(false);
  });

  it("blokuje gest, dopóki trzyma go co najmniej jedna blokada", () => {
    const releaseA = swipe.acquireNavigationSwipeLock();
    const releaseB = swipe.acquireNavigationSwipeLock();
    expect(swipe.isNavigationSwipeLocked()).toBe(true);

    releaseA();
    expect(swipe.isNavigationSwipeLocked()).toBe(true);

    releaseB();
    expect(swipe.isNavigationSwipeLocked()).toBe(false);
  });

  it("ponowne zdjęcie tej samej blokady nie zwalnia cudzej", () => {
    const releaseA = swipe.acquireNavigationSwipeLock();
    swipe.acquireNavigationSwipeLock();

    releaseA();
    releaseA();

    expect(swipe.isNavigationSwipeLocked()).toBe(true);
  });
});

describe("acquireDbLock", () => {
  const STATE_KEY = "__investSimulatorDbLockState";
  const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");

  type LockCallback = (lock: object | null) => unknown;
  const request =
    jest.fn<(name: string, options: object, callback: LockCallback) => void>();

  const setLocks = (value: unknown) =>
    Object.defineProperty(navigator, "locks", { configurable: true, value });

  // Stan blokady jest trzymany w globalThis (przetrwa Fast Refresh), więc
  // przed każdym testem go czyścimy i ładujemy świeżą kopię modułu.
  const loadDbLock = () => {
    delete (globalThis as Record<string, unknown>)[STATE_KEY];
    let loaded!: DbLockModule;
    jest.isolateModules(() => {
      loaded = jest.requireActual<DbLockModule>("../database/dbLock");
    });
    return loaded;
  };

  beforeEach(() => {
    request.mockReset();
  });

  afterEach(() => {
    if (originalLocks) {
      Object.defineProperty(navigator, "locks", originalLocks);
    } else {
      delete (navigator as unknown as Record<string, unknown>).locks;
    }
    delete (globalThis as Record<string, unknown>)[STATE_KEY];
  });

  it("bez Web Locks API (telefon) zawsze przyznaje dostęp", async () => {
    setLocks(undefined);
    await expect(loadDbLock().acquireDbLock()).resolves.toBe(true);
  });

  it("przejmuje blokadę bez czekania i nie prosi o nią drugi raz", async () => {
    request.mockImplementation((_name, _options, callback) => {
      void callback({});
    });
    setLocks({ request });
    const { acquireDbLock } = loadDbLock();

    await expect(acquireDbLock()).resolves.toBe(true);
    await expect(acquireDbLock()).resolves.toBe(true);

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(
      "db-owner",
      { ifAvailable: true },
      expect.any(Function),
    );
  });

  it("gdy baza jest otwarta w innej karcie, odmawia i pozwala spróbować ponownie", async () => {
    request.mockImplementationOnce((_name, _options, callback) => {
      void callback(null);
    });
    request.mockImplementationOnce((_name, _options, callback) => {
      void callback({});
    });
    setLocks({ request });
    const { acquireDbLock } = loadDbLock();

    await expect(acquireDbLock()).resolves.toBe(false);
    // Czekamy, aż moduł wyczyści nieudaną próbę.
    await Promise.resolve();
    await expect(acquireDbLock()).resolves.toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
