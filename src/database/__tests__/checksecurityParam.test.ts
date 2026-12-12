import { describe, expect, it } from "@jest/globals";

import {
  AVATAR_DATA_URL_MAX_LENGTH,
  normalizeAndValidateSymbol,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  validateAvatarUrl,
  validateNewPassword,
  validateBoolean,
  validateCurrencyCode,
  validateDate,
  validateIconWallet,
  validateNumberReal,
  validateUserName,
  validateWalletName,
} from "../checkSecurityParam";

describe("normalizeAndValidateSymbol", () => {
  it("normalizuje symbol", () => {
    expect(normalizeAndValidateSymbol(" pko.wa ")).toBe("PKO.WA");
  });

  it.each(["", "A".repeat(21), "PKO WA", "PKO; DROP TABLE users;--"])(
    "odrzuca niepoprawny symbol: %s",
    (value) => {
      expect(() => normalizeAndValidateSymbol(value)).toThrow();
    },
  );

  it("akceptuje poprawne symbole giełdowe", () => {
    expect(normalizeAndValidateSymbol("BRK-B")).toBe("BRK-B");
    expect(normalizeAndValidateSymbol("^GSPC")).toBe("^GSPC");
    expect(normalizeAndValidateSymbol("EURUSD=X")).toBe("EURUSD=X");
  });
});

describe("validateUserName", () => {
  it("usuwa spacje", () => {
    expect(validateUserName(" Jan Kowalski ")).toBe("Jan Kowalski");
  });

  it.each([
    "",
    " ".repeat(3),
    "a".repeat(31),
    "Jan'; DROP TABLE users;--",
    "Jan<script>alert(1)</script>",
  ])("odrzuca niepoprawną nazwę: %s", (value) => {
    expect(() => validateUserName(value)).toThrow();
  });

  it.each(["Łukasz Żółć", "Gęś_ćma-2", "ĄĆĘŁŃÓŚŹŻ"])(
    "akceptuje polskie litery: %s",
    (value) => {
      expect(validateUserName(value)).toBe(value);
    },
  );

  it("akceptuje nazwę o maksymalnej długości", () => {
    const name = "a".repeat(USERNAME_MAX_LENGTH);
    expect(validateUserName(name)).toBe(name);
  });

  it("zwraca czytelny komunikat dla pustej nazwy", () => {
    expect(() => validateUserName("   ")).toThrow("Nazwa konta jest wymagana");
  });
});

describe("validateNewPassword", () => {
  it("akceptuje poprawne i zgodne hasło bez przycinania", () => {
    expect(validateNewPassword(" tajne1 ", " tajne1 ")).toBe(" tajne1 ");
  });

  it("akceptuje hasło o granicznych długościach", () => {
    const min = "a".repeat(PASSWORD_MIN_LENGTH);
    const max = "a".repeat(PASSWORD_MAX_LENGTH);
    expect(validateNewPassword(min, min)).toBe(min);
    expect(validateNewPassword(max, max)).toBe(max);
  });

  it("odrzuca za krótkie hasło", () => {
    const short = "a".repeat(PASSWORD_MIN_LENGTH - 1);
    expect(() => validateNewPassword(short, short)).toThrow("co najmniej");
  });

  it("odrzuca za długie hasło", () => {
    const long = "a".repeat(PASSWORD_MAX_LENGTH + 1);
    expect(() => validateNewPassword(long, long)).toThrow("maksymalnie");
  });

  it("odrzuca różne hasła", () => {
    expect(() => validateNewPassword("tajne123", "tajne124")).toThrow(
      "Hasła nie są takie same",
    );
  });
});

describe("validateWalletName", () => {
  it("usuwa spacje", () => {
    expect(validateWalletName(" Portfel testowy ")).toBe("Portfel testowy");
  });

  it("akceptuje polskie litery", () => {
    expect(validateWalletName("Główny portfel")).toBe("Główny portfel");
    expect(validateWalletName("ŻÓŁTE Oszczędności")).toBe("ŻÓŁTE Oszczędności");
  });

  it.each([
    "",
    "a".repeat(31),
    "Portfel'; DROP TABLE wallet;--",
    "Portfel<script>",
  ])("odrzuca niepoprawną nazwę: %s", (value) => {
    expect(() => validateWalletName(value)).toThrow();
  });
});

describe("validateAvatarUrl", () => {
  it.each([
    "https://example.com/avatar.png",
    "http://example.com/avatar.png",
    "file:///avatar.png",
    "content://media/avatar",
    "data:image/png;base64,iVBORw0KGgo=",
  ])("akceptuje poprawny URL: %s", (value) => {
    expect(validateAvatarUrl(value)).toBe(value);
  });

  it.each([
    "",
    "not-a-url",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "https://example.com/' OR '1'='1",
  ])("odrzuca niepoprawny lub niebezpieczny URL: %s", (value) => {
    expect(() => validateAvatarUrl(value)).toThrow();
  });

  it.each([
    "data:image/png;base64,iVBORw0KGgo=",
    "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    "data:image/webp;base64,UklGRh4AAABXRUJQ",
  ])("akceptuje zmniejszony avatar z weba: %s", (value) => {
    expect(validateAvatarUrl(value)).toBe(value);
  });

  it.each([
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/png,iVBORw0KGgo",
    "data:image/png;base64,<script>",
    "blob:http://localhost:8082/1b2c3d",
  ])("odrzuca niebezpieczny lub nietrwały adres zdjęcia: %s", (value) => {
    expect(() => validateAvatarUrl(value)).toThrow();
  });

  it("odrzuca za duże zdjęcie zapisane jako data URL", () => {
    const prefix = "data:image/png;base64,";
    const tooBig = prefix + "A".repeat(AVATAR_DATA_URL_MAX_LENGTH);
    expect(() => validateAvatarUrl(tooBig)).toThrow("Zdjęcie jest za duże");
  });
});

describe("validateNumberReal", () => {
  it("akceptuje liczby skończone", () => {
    expect(validateNumberReal(0)).toBe(0);
    expect(validateNumberReal(-10.5)).toBe(-10.5);
  });

  it.each([NaN, Infinity, -Infinity])(
    "odrzuca niepoprawną liczbę: %s",
    (value) => {
      expect(() => validateNumberReal(value)).toThrow();
    },
  );
});

describe("validateCurrencyCode", () => {
  it("normalizuje kod waluty", () => {
    expect(validateCurrencyCode(" pln ")).toBe("PLN");
  });

  it.each(["", "PL", "PLNX", "123", "PL'; DROP TABLE wallet;--", "P L"])(
    "odrzuca niepoprawny kod: %s",
    (value) => {
      expect(() => validateCurrencyCode(value)).toThrow();
    },
  );
});

describe("validateIconWallet", () => {
  it("akceptuje poprawną nazwę ikony", () => {
    expect(validateIconWallet("wallet-outline")).toBe("wallet-outline");
  });

  it.each([
    "",
    "WalletOutline",
    "wallet_outline",
    "wallet outline",
    "wallet'; DROP TABLE wallet;--",
    "a".repeat(51),
  ])("odrzuca niepoprawną ikonę: %s", (value) => {
    expect(() => validateIconWallet(value)).toThrow();
  });
});

describe("validateDate", () => {
  it("akceptuje poprawne daty jako timestamp", () => {
    expect(validateDate(0)).toBe(0);
    expect(validateDate(1_700_000_000_000)).toBe(1_700_000_000_000);
  });

  it.each([NaN, Infinity, -Infinity, -1])(
    "odrzuca niepoprawną datę: %s",
    (value) => {
      expect(() => validateDate(value)).toThrow();
    },
  );
});

describe("validateBoolean", () => {
  it("akceptuje 0 i 1", () => {
    expect(validateBoolean(0)).toBe(0);
    expect(validateBoolean(1)).toBe(1);
  });

  it.each([-1, 2, NaN, Infinity])(
    "odrzuca niepoprawną wartość logiczną: %s",
    (value) => {
      expect(() => validateBoolean(value)).toThrow();
    },
  );
});
