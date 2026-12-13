import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

// Platforma jest przełączana w testach; moduł czyta Platform.OS przy każdym wywołaniu.
const mockPlatform = { OS: "web" as "web" | "ios" };
const mockSecureStore = new Map<string, string>();

jest.mock("react-native", () => ({ Platform: mockPlatform }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(
    async (key: string) => mockSecureStore.get(key) ?? null,
  ),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  }),
}));

// Moduł ładujemy dopiero po utworzeniu atrap — statyczny import zostałby
// przeniesiony na początek pliku, zanim powstaną obiekty `mock*`.
let getActiveAccountId: typeof import("../activeAccount").getActiveAccountId;
let getLoggedIn: typeof import("../activeAccount").getLoggedIn;
let setActiveAccountId: typeof import("../activeAccount").setActiveAccountId;
let setLoggedIn: typeof import("../activeAccount").setLoggedIn;

beforeAll(() => {
  const loaded =
    jest.requireActual<typeof import("../activeAccount")>("../activeAccount");
  ({ getActiveAccountId, getLoggedIn, setActiveAccountId, setLoggedIn } =
    loaded);
});

const webStorage = new Map<string, string>();

beforeEach(() => {
  webStorage.clear();
  mockSecureStore.clear();
  mockPlatform.OS = "web";
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => webStorage.get(key) ?? null,
      setItem: (key: string, value: string) => webStorage.set(key, value),
    },
  });
});

describe("activeAccount na webie", () => {
  it("zapamiętuje aktywne konto w localStorage", async () => {
    await setActiveAccountId(7);
    expect(await getActiveAccountId()).toBe(7);
    expect(mockSecureStore.size).toBe(0);
  });

  it("zapamiętuje wylogowanie", async () => {
    await setLoggedIn(false);
    expect(await getLoggedIn()).toBe(false);
    await setLoggedIn(true);
    expect(await getLoggedIn()).toBe(true);
  });

  it("bez zapisanych danych wraca do konta nr 1 i stanu zalogowania", async () => {
    expect(await getActiveAccountId()).toBe(1);
    expect(await getLoggedIn()).toBe(true);
  });

  it("ignoruje uszkodzoną wartość ID konta", async () => {
    webStorage.set("investsimulator.activeAccountId", "abc");
    expect(await getActiveAccountId()).toBe(1);
  });
});

describe("activeAccount na telefonie", () => {
  it("korzysta z SecureStore, nie z localStorage", async () => {
    mockPlatform.OS = "ios";
    await setActiveAccountId(3);
    expect(await getActiveAccountId()).toBe(3);
    expect(webStorage.size).toBe(0);
  });
});
