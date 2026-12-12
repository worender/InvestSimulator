import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { Platform } from "react-native";
// jest.mock poniżej jest wynoszony (babel-jest) przed importy, więc moduł haseł dostaje atrapy.
import {
  checkPassword,
  clearPassword,
  hasPassword,
  isPasswordStorageAvailable,
  setPassword,
  verifyPassword,
} from "../passwords";

/** Zawartość SecureStore w testach (klucz → wartość). */
const mockStore = new Map<string, string>();
/** Czy SecureStore działa (`false` — brak implementacji natywnej). */
let mockStoreAvailable = true;
/** Czy odczyt ma się nie powieść mimo dostępnego magazynu (np. błąd Keystore). */
let mockReadFails = false;

jest.mock("expo-secure-store", () => ({
  isAvailableAsync: jest.fn(async () => mockStoreAvailable),
  getItemAsync: jest.fn(async (key: string) => {
    if (!mockStoreAvailable)
      throw new TypeError("getValueWithKeyAsync is not a function");
    if (mockReadFails) throw new Error("Could not decrypt the value");
    return mockStore.get(key) ?? null;
  }),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    if (!mockStoreAvailable)
      throw new TypeError("setValueWithKeyAsync is not a function");
    mockStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    if (!mockStoreAvailable)
      throw new TypeError("deleteValueWithKeyAsync is not a function");
    mockStore.delete(key);
  }),
}));

// Prawdziwy SHA-256 i losowa sól z Node zamiast atrap jest-expo.
jest.mock("expo-crypto", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- fabryka jest.mock nie może używać importów
  const nodeCrypto = require("node:crypto") as {
    createHash: (algorithm: string) => {
      update: (data: string) => { digest: (encoding: string) => string };
    };
    randomUUID: () => string;
  };
  return {
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_algorithm: string, data: string) =>
      nodeCrypto.createHash("sha256").update(data).digest("hex"),
    randomUUID: () => nodeCrypto.randomUUID(),
  };
});

const KEY = "investsimulator.password.1";

beforeEach(() => {
  mockStore.clear();
  mockStoreAvailable = true;
  mockReadFails = false;
});

describe("setPassword", () => {
  it("nie zapisuje hasła wprost — tylko sól i skrót SHA-256", async () => {
    await setPassword(1, "tajne-haslo");

    const stored = mockStore.get(KEY) ?? "";
    const [salt, digest] = stored.split(":");
    expect(stored).not.toContain("tajne-haslo");
    expect(salt).toMatch(/^[0-9a-f-]{36}$/);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("losuje nową sól przy każdym zapisie (to samo hasło → inny skrót)", async () => {
    await setPassword(1, "tajne-haslo");
    const first = mockStore.get(KEY);
    await setPassword(1, "tajne-haslo");

    expect(mockStore.get(KEY)).not.toBe(first);
    expect(await verifyPassword(1, "tajne-haslo")).toBe(true);
  });

  it("hasła różnych kont są niezależne", async () => {
    await setPassword(1, "haslo-pierwsze");
    await setPassword(2, "haslo-drugie");

    expect(await verifyPassword(1, "haslo-drugie")).toBe(false);
    expect(await verifyPassword(2, "haslo-drugie")).toBe(true);
  });
});

describe("verifyPassword", () => {
  it("przyjmuje poprawne i odrzuca błędne hasło", async () => {
    await setPassword(1, "tajne-haslo");

    expect(await verifyPassword(1, "tajne-haslo")).toBe(true);
    expect(await verifyPassword(1, "tajne-hasl0")).toBe(false);
    expect(await verifyPassword(1, "")).toBe(false);
  });

  it("rozróżnia wielkość liter i spacje na końcu", async () => {
    await setPassword(1, "Haslo123");

    expect(await verifyPassword(1, "haslo123")).toBe(false);
    expect(await verifyPassword(1, "Haslo123 ")).toBe(false);
  });

  it("konto bez hasła przepuszcza dowolne hasło", async () => {
    expect(await verifyPassword(1, "cokolwiek")).toBe(true);
  });

  it("uszkodzony zapis hasła odrzuca każde hasło", async () => {
    mockStore.set(KEY, "bez-dwukropka");
    expect(await verifyPassword(1, "bez-dwukropka")).toBe(false);
  });
});

describe("checkPassword", () => {
  it("rozróżnia hasło poprawne, błędne i brak hasła", async () => {
    expect(await checkPassword(1, "cokolwiek")).toBe("ok");
    await setPassword(1, "tajne-haslo");

    expect(await checkPassword(1, "tajne-haslo")).toBe("ok");
    expect(await checkPassword(1, "zle-haslo")).toBe("wrong");
  });

  it("uszkodzony zapis to błąd odczytu, a nie błędne hasło", async () => {
    mockStore.set(KEY, "bez-dwukropka");
    expect(await checkPassword(1, "bez-dwukropka")).toBe("unreadable");
  });

  it("bez magazynu haseł konto nie wymaga hasła", async () => {
    mockStoreAvailable = false;
    expect(await checkPassword(1, "cokolwiek")).toBe("ok");
  });
});

describe("błąd odczytu na telefonie (fail closed)", () => {
  it("konto jest traktowane jako chronione, a hasło nie przechodzi", async () => {
    await setPassword(1, "tajne-haslo");
    mockReadFails = true;

    expect(await hasPassword(1)).toBe(true);
    expect(await checkPassword(1, "tajne-haslo")).toBe("unreadable");
    expect(await verifyPassword(1, "tajne-haslo")).toBe(false);
  });

  it("także konto bez hasła nie jest otwierane, gdy nie da się tego sprawdzić", async () => {
    mockReadFails = true;

    expect(await hasPassword(1)).toBe(true);
    expect(await checkPassword(1, "")).toBe("unreadable");
  });

  it("po ustąpieniu błędu wszystko działa jak wcześniej", async () => {
    await setPassword(1, "tajne-haslo");
    mockReadFails = true;
    expect(await checkPassword(1, "tajne-haslo")).toBe("unreadable");

    mockReadFails = false;
    expect(await checkPassword(1, "tajne-haslo")).toBe("ok");
  });
});

describe("hasPassword i clearPassword", () => {
  it("po usunięciu hasła konto go nie wymaga", async () => {
    await setPassword(1, "tajne-haslo");
    expect(await hasPassword(1)).toBe(true);

    await clearPassword(1);

    expect(await hasPassword(1)).toBe(false);
    expect(await verifyPassword(1, "inne")).toBe(true);
  });
});

describe("brak magazynu haseł", () => {
  it("magazyn jest niedostępny, a konta nie mają hasła", async () => {
    mockStoreAvailable = false;

    expect(await isPasswordStorageAvailable()).toBe(false);
    expect(await hasPassword(1)).toBe(false);
    await expect(clearPassword(1)).resolves.toBeUndefined();
  });

  it("próba zapisu hasła kończy się błędem (formularze ukrywają tę opcję)", async () => {
    mockStoreAvailable = false;
    await expect(setPassword(1, "tajne-haslo")).rejects.toThrow();
  });
});

describe("web (localStorage zamiast SecureStore)", () => {
  /** Zawartość `localStorage` przeglądarki w testach. */
  const mockLocalStorage = new Map<string, string>();
  const localStorageStub = {
    getItem: (key: string) => mockLocalStorage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mockLocalStorage.set(key, value);
    },
    removeItem: (key: string) => {
      mockLocalStorage.delete(key);
    },
  };

  beforeEach(() => {
    mockLocalStorage.clear();
    // Na webie expo-secure-store nie działa — nie może być użyty.
    mockStoreAvailable = false;
    jest.replaceProperty(Platform, "OS", "web");
    Object.defineProperty(globalThis, "localStorage", {
      value: localStorageStub,
      configurable: true,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it("zapisuje sól i skrót w localStorage, a hasło działa jak na telefonie", async () => {
    expect(await isPasswordStorageAvailable()).toBe(true);
    expect(await hasPassword(1)).toBe(false);

    await setPassword(1, "tajne-haslo");

    const stored = mockLocalStorage.get(KEY) ?? "";
    expect(stored).not.toContain("tajne-haslo");
    expect(stored).toMatch(/^[0-9a-f-]{36}:[0-9a-f]{64}$/);
    expect(mockStore.size).toBe(0);
    expect(await hasPassword(1)).toBe(true);
    expect(await checkPassword(1, "tajne-haslo")).toBe("ok");
    expect(await checkPassword(1, "zle-haslo")).toBe("wrong");
  });

  it("po usunięciu hasła konto go nie wymaga", async () => {
    await setPassword(1, "tajne-haslo");
    await clearPassword(1);

    expect(mockLocalStorage.has(KEY)).toBe(false);
    expect(await hasPassword(1)).toBe(false);
  });

  it("bez localStorage (np. zablokowany) konta nie mają haseł", async () => {
    delete (globalThis as { localStorage?: unknown }).localStorage;

    expect(await isPasswordStorageAvailable()).toBe(false);
    expect(await hasPassword(1)).toBe(false);
    await expect(setPassword(1, "tajne-haslo")).rejects.toThrow();
  });
});
