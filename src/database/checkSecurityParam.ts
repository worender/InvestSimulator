/**
 * Walidacja danych przed zapisem do bazy SQLite.
 *
 * Każda funkcja sprawdza jedną wartość i zwraca ją (czasem znormalizowaną),
 * a przy niepoprawnej wartości rzuca `Error` z polskim komunikatem, który
 * można pokazać użytkownikowi. Testy: `src/database/__tests__/checksecurityParam.test.ts`.
 *
 * @module src/database/checkSecurityParam
 */
/**
 * Normalizuje (przycięcie, wielkie litery) i sprawdza symbol instrumentu.
 *
 * Dozwolone: do 20 znaków, litery, cyfry, `.` i `-`, opcjonalne `^` na
 * początku (indeksy) i `=X` na końcu (waluty).
 *
 * @param value Symbol, np. `"pko.wa"`.
 * @returns Symbol wielkimi literami, np. `"PKO.WA"`.
 * @throws Gdy symbol jest pusty, za długi lub ma niedozwolone znaki.
 *
 * @example
 * normalizeAndValidateSymbol(" brk-b ");  // "BRK-B"
 * normalizeAndValidateSymbol("^GSPC");    // "^GSPC"
 * normalizeAndValidateSymbol("EURUSD=X"); // "EURUSD=X"
 */
export function normalizeAndValidateSymbol(value: string): string {
  const symbol = value.trim().toUpperCase();

  // Przykłady: PKO.WA, BRK-B, ^GSPC, EURUSD=X
  if (
    symbol.length === 0 ||
    symbol.length > 20 ||
    !/^[A-Z0-9^][A-Z0-9.-]{0,18}(?:=[A-Z])?$/.test(symbol)
  ) {
    throw new Error("Nieprawidłowy symbol instrumentu");
  }

  return symbol;
}

/** Maksymalna długość nazwy konta (wspólna dla formularzy i bazy). */
export const USERNAME_MAX_LENGTH = 30;
/** Minimalna długość nowego hasła. */
export const PASSWORD_MIN_LENGTH = 6;
/** Maksymalna długość nowego hasła. */
export const PASSWORD_MAX_LENGTH = 64;

// Polskie litery wypisane jawnie zamiast \p{L}, żeby nie zależeć od obsługi
// Unicode property escapes w silniku JS.
const USERNAME_PATTERN = /^[a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ._ -]+$/;

/**
 * Sprawdza nazwę konta: 1–30 znaków (po przycięciu), tylko litery (także
 * polskie), cyfry, spacje, `.`, `_` i `-`.
 *
 * @param value Nazwa konta.
 * @returns Przycięta nazwa.
 * @throws Gdy nazwa jest pusta, za długa lub ma niedozwolone znaki.
 */
export function validateUserName(value: string): string {
  const userName = value.trim();

  if (userName.length === 0) {
    throw new Error("Nazwa konta jest wymagana");
  } else if (userName.length > USERNAME_MAX_LENGTH) {
    throw new Error(
      `Nazwa konta może mieć maksymalnie ${USERNAME_MAX_LENGTH} znaków`,
    );
  } else if (!USERNAME_PATTERN.test(userName)) {
    throw new Error(
      "Nazwa użytkownika może zawierać tylko litery, cyfry, spacje, kropki, podkreślenia i myślniki",
    );
  }

  return userName;
}

/**
 * Sprawdza nowe hasło: 6–64 znaki i zgodność z powtórzeniem.
 * Hasło nie jest przycinane — spacje na początku i końcu są jego częścią.
 *
 * @param password Nowe hasło.
 * @param confirmation Powtórzone hasło.
 * @returns To samo hasło.
 * @throws Gdy hasło ma złą długość albo różni się od powtórzenia.
 */
export function validateNewPassword(
  password: string,
  confirmation: string,
): string {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(
      `Hasło musi mieć co najmniej ${PASSWORD_MIN_LENGTH} znaków`,
    );
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    throw new Error(`Hasło może mieć maksymalnie ${PASSWORD_MAX_LENGTH} znaki`);
  } else if (password !== confirmation) {
    throw new Error("Hasła nie są takie same");
  }

  return password;
}

/**
 * Sprawdza nazwę portfela: 1–30 znaków, litery (także polskie), cyfry,
 * spacje, `.`, `_` i `-`.
 *
 * @param value Nazwa portfela.
 * @returns Przycięta nazwa.
 * @throws Gdy nazwa jest pusta, za długa lub ma niedozwolone znaki.
 */
export function validateWalletName(value: string): string {
  const userName = value.trim();

  if (userName.length === 0 || userName.length > 30) {
    throw new Error("Nieprawidłowa nazwa portfela");
  } else if (!/^[a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ._ -]+$/.test(userName)) {
    // Polskie litery są dozwolone — domyślny portfel to „Główny portfel”.
    throw new Error(
      "Nazwa portfela może zawierać tylko litery, cyfry, kropki, podkreślenia i myślniki",
    );
  }

  return userName;
}

/**
 * Maksymalna długość avatara zapisanego jako data URL. Na webie avatar jest
 * zmniejszany do 256×256 i zapisywany bezpośrednio w bazie (adres `blob:` z
 * przeglądarki wygasa po odświeżeniu strony). Limit ~300 KB z dużym zapasem
 * mieści taki obrazek, a blokuje zapis pełnych zdjęć.
 */
export const AVATAR_DATA_URL_MAX_LENGTH = 300_000;
const AVATAR_DATA_URL_PATTERN =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * Sprawdza adres zdjęcia profilowego.
 *
 * Data URL (`data:image/png|jpeg|webp;base64,...`) jest przyjmowany do
 * {@link AVATAR_DATA_URL_MAX_LENGTH} znaków. Pozostałe adresy muszą mieć
 * 1–500 znaków, nie mogą zawierać znaków `<`, `>`, `"`, `'` ani grawisu
 * (ochrona przed wstrzyknięciem HTML) i muszą być poprawnym URL z protokołem
 * `http:`, `https:`, `file:` lub `content:` (`content:` to zdjęcia z galerii Androida).
 *
 * @param value Adres zdjęcia.
 * @returns Przycięty adres.
 * @throws Gdy adres jest niepoprawny, za duży lub ma nieobsługiwany protokół.
 */
export function validateAvatarUrl(value: string): string {
  const avatarUrl = value.trim();

  if (avatarUrl.startsWith("data:")) {
    if (avatarUrl.length > AVATAR_DATA_URL_MAX_LENGTH) {
      throw new Error("Zdjęcie jest za duże");
    }
    if (!AVATAR_DATA_URL_PATTERN.test(avatarUrl)) {
      throw new Error("Nieobsługiwany typ adresu zdjęcia");
    }
    return avatarUrl;
  }

  const allowedProtocols = ["http:", "https:", "file:", "content:"];

  if (avatarUrl.length === 0 || avatarUrl.length > 500) {
    throw new Error("Nieprawidłowy URL avatara");
  }

  if (/[<>"'`]/.test(avatarUrl)) {
    throw new Error("Nieprawidłowy URL avatara");
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(avatarUrl);
  } catch {
    throw new Error("Nieprawidłowy URL avatara");
  }

  if (!allowedProtocols.includes(parsedUrl.protocol)) {
    throw new Error("Nieobsługiwany typ adresu zdjęcia");
  }

  return avatarUrl;
}

/**
 * Sprawdza, czy wartość jest skończoną liczbą (nie `NaN` i nie `Infinity`).
 * Nie sprawdza znaku — dodatniość weryfikuje wywołujący.
 *
 * @param value Liczba do sprawdzenia.
 * @returns Ta sama liczba.
 * @throws Gdy liczba nie jest skończona.
 */
export function validateNumberReal(value: number): number {
  if (isNaN(value) || !isFinite(value)) {
    throw new Error("Nieprawidłowa liczba");
  }

  return value;
}

/**
 * Normalizuje i sprawdza kod waluty: dokładnie 3 litery (ISO 4217).
 *
 * @param value Kod waluty, np. `"pln"`.
 * @returns Kod wielkimi literami, np. `"PLN"`.
 * @throws Gdy kod nie ma 3 liter.
 */
export function validateCurrencyCode(value: string): string {
  const currencyCode = value.trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    throw new Error("Nieprawidłowy kod waluty");
  }

  return currencyCode;
}

/**
 * Sprawdza nazwę ikony portfela (nazwa ikony Ionicons, np. `"wallet-outline"`):
 * 1–50 znaków, tylko małe litery, cyfry i `-`.
 *
 * @param value Nazwa ikony.
 * @returns Przycięta nazwa.
 * @throws Gdy nazwa jest pusta, za długa lub ma niedozwolone znaki.
 */
export function validateIconWallet(value: string): string {
  const iconWallet = value.trim();

  if (
    iconWallet.length === 0 ||
    iconWallet.length > 50 ||
    !/^[a-z0-9-]+$/.test(iconWallet)
  ) {
    throw new Error("Nieprawidłowa nazwa ikony portfela");
  }

  return iconWallet;
}

/**
 * Sprawdza znacznik czasu w milisekundach: skończona liczba, nie mniejsza niż 0.
 *
 * @param value Znacznik czasu (np. `Date.now()`).
 * @returns Ten sam znacznik.
 * @throws Gdy wartość nie jest poprawnym znacznikiem czasu.
 */
export function validateDate(value: number): number {
  if (isNaN(value) || !isFinite(value) || value < 0) {
    throw new Error("Nieprawidłowa data");
  }

  return value;
}

/**
 * Sprawdza identyfikator rekordu: dodatnia liczba całkowita.
 *
 * @param value Identyfikator.
 * @param label Opis identyfikatora do komunikatu błędu, np. `"identyfikator kategorii"`.
 * @returns Ten sam identyfikator.
 * @throws `Error("Nieprawidłowy <label>")`, gdy identyfikator jest niepoprawny.
 */
export function validateId(value: number, label: string): number {
  if (value <= 0 || !Number.isInteger(value)) {
    throw new Error(`Nieprawidłowy ${label}`);
  }

  return value;
}

/**
 * Sprawdza, czy liczba jest dodatnią liczbą całkowitą (np. licznik).
 *
 * @param value Sprawdzana liczba.
 * @returns Ta sama liczba.
 * @throws Gdy liczba nie jest dodatnią liczbą całkowitą (patrz {@link validateId}).
 */
export function validateNumberPositiveInteger(value: number): number {
  validateId(value, "liczba całkowita dodatnia");
  return value;
}

/**
 * Sprawdza identyfikator użytkownika (patrz {@link validateId}).
 *
 * @param value Identyfikator użytkownika.
 * @returns Ten sam identyfikator.
 * @throws Gdy identyfikator nie jest dodatnią liczbą całkowitą.
 */
export function validateUserId(value: number): number {
  return validateId(value, "identyfikator użytkownika");
}

/**
 * Sprawdza identyfikator portfela (patrz {@link validateId}).
 *
 * @param value Identyfikator portfela.
 * @returns Ten sam identyfikator.
 * @throws Gdy identyfikator nie jest dodatnią liczbą całkowitą.
 */
export function validateWalletId(value: number): number {
  return validateId(value, "identyfikator portfela");
}

/**
 * Sprawdza wartość logiczną w formacie SQLite: `0` albo `1`.
 *
 * @param value Wartość do sprawdzenia.
 * @returns Ta sama wartość.
 * @throws Gdy wartość jest inna niż `0` lub `1`.
 */
export function validateBoolean(value: number): number {
  if (value !== 0 && value !== 1) {
    throw new Error("Nieprawidłowa wartość logiczna");
  }
  return value;
}
