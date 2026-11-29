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

// Wspólne limity dla formularzy kont i walidacji w bazie danych.
export const USERNAME_MAX_LENGTH = 30;
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 64;

// Polskie litery wypisane jawnie zamiast \p{L}, żeby nie zależeć od obsługi
// Unicode property escapes w silniku JS.
const USERNAME_PATTERN = /^[a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ._ -]+$/;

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

// Hasło nie jest przycinane — spacje na początku i końcu są jego częścią.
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

export function validateWalletName(value: string): string {
  const userName = value.trim();

  if (userName.length === 0 || userName.length > 30) {
    throw new Error("Nieprawidłowa nazwa portfela");
  } else if (!/^[a-zA-Z0-9._ -]+$/.test(userName)) {
    throw new Error(
      "Nazwa portfela może zawierać tylko litery, cyfry, kropki, podkreślenia i myślniki",
    );
  }

  return userName;
}

// Na webie avatar jest zmniejszany do 256×256 i zapisywany bezpośrednio w bazie
// jako data URL (adres `blob:` z przeglądarki wygasa po odświeżeniu strony).
// Limit ~300 KB z dużym zapasem mieści taki obrazek, a blokuje zapis pełnych zdjęć.
export const AVATAR_DATA_URL_MAX_LENGTH = 300_000;
const AVATAR_DATA_URL_PATTERN =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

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

export function validateNumberReal(value: number): number {
  if (isNaN(value) || !isFinite(value)) {
    throw new Error("Nieprawidłowa liczba");
  }

  return value;
}

export function validateCurrencyCode(value: string): string {
  const currencyCode = value.trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    throw new Error("Nieprawidłowy kod waluty");
  }

  return currencyCode;
}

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

export function validateDate(value: number): number {
  if (isNaN(value) || !isFinite(value) || value < 0) {
    throw new Error("Nieprawidłowa data");
  }

  return value;
}

// Wspólna walidacja dodatnich identyfikatorów całkowitych
export function validateId(value: number, label: string): number {
  if (value <= 0 || !Number.isInteger(value)) {
    throw new Error(`Nieprawidłowy ${label}`);
  }

  return value;
}

export function validateUserId(value: number): number {
  return validateId(value, "identyfikator użytkownika");
}

export function validateWalletId(value: number): number {
  return validateId(value, "identyfikator portfela");
}

export function validateBoolean(value: number): number {
  if (value !== 0 && value !== 1) {
    throw new Error("Nieprawidłowa wartość logiczna");
  }
  return value;
}
