/**
 * Zestawy danych testowych dla testów funkcjonalnych.
 *
 * Dobór danych: klasy równoważności (poprawne / niepoprawne) i analiza
 * wartości granicznych (np. długość nazwy 30 i 31 znaków przy limicie 30).
 */

/** Nazwy nowego portfela — walidacja `validateWalletName` (1–30 znaków, litery, cyfry, `._ -`). */
export const walletNames = [
  {
    id: "zwykla",
    name: "Emerytura",
    expected: "ok",
    why: "typowa nazwa (klasa poprawna)",
  },
  {
    id: "polskie-znaki",
    name: "Zażółć gęślą jaźń",
    expected: "ok",
    why: "polskie litery są dozwolone",
  },
  {
    id: "granica-30",
    name: "A".repeat(30),
    expected: "ok",
    why: "wartość graniczna — dokładnie 30 znaków",
  },
  {
    id: "granica-31",
    name: "B".repeat(31),
    expected: "error",
    why: "wartość graniczna — 31 znaków (o 1 za dużo)",
  },
  {
    id: "znak-specjalny",
    name: "Portfel#1",
    expected: "error",
    why: "niedozwolony znak `#` (klasa niepoprawna)",
  },
  {
    id: "same-spacje",
    name: "   ",
    expected: "blocked",
    why: "pusta nazwa po przycięciu — przycisk nieaktywny",
  },
];

/** Wpłaty na portfel startowy (saldo 10 000,00 zł). */
export const deposits = [
  { id: "500", amount: "500", expectedBalance: "10 500,00 zł" },
  { id: "grosze", amount: "1234,56", expectedBalance: "11 234,56 zł" },
];

/** Wypłaty, które muszą zostać zablokowane (saldo 10 000,00 zł). */
export const blockedWithdrawals = [
  { id: "ponad-saldo", amount: "20000" },
  { id: "o-grosz-za-duzo", amount: "10000,01" },
];

/** Frazy wyszukiwarki instrumentów (dane na żywo z Yahoo przez backend). */
export const searchQueries = [
  { id: "apple", query: "Apple", expectedSymbol: "AAPL" },
  { id: "microsoft", query: "Microsoft", expectedSymbol: "MSFT" },
];
