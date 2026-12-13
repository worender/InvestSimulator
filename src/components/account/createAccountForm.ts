/**
 * Logika formularza zakładania konta — typy pól, walidacja i komunikaty.
 *
 * Moduł nie zależy od React Native, więc walidację da się testować
 * jednostkowo bez renderowania panelu ({@link validateCreateAccountForm}).
 *
 * @module src/components/account/createAccountForm
 */
import {
  PASSWORD_MIN_LENGTH,
  validateNewPassword,
  validateUserName,
} from "../../database/checkSecurityParam";

/** Aktualne wartości pól panelu zakładania konta. */
export type CreateAccountFormValues = {
  /** Nazwa konta wpisana przez użytkownika. */
  name: string;
  /** Czy użytkownik włączył ochronę konta hasłem. */
  usePassword: boolean;
  /** Nowe hasło (sprawdzane tylko przy `usePassword`). */
  password: string;
  /** Powtórzone hasło — musi być identyczne z `password`. */
  confirmation: string;
};

/**
 * Błędy walidacji przypisane do pól formularza. Brak klucza oznacza,
 * że dane pole jest poprawne.
 */
export type CreateAccountFormErrors = {
  /** Błąd nazwy konta (pusta, za długa, niedozwolone znaki). */
  name?: string;
  /** Błąd hasła (np. za krótkie). */
  password?: string;
  /** Błąd powtórzenia hasła (hasła nie są takie same). */
  confirmation?: string;
};

/**
 * Dane przekazywane do zapisu konta po pozytywnej walidacji formularza
 * (np. do `addAccount` z kontekstu motywu).
 */
export type CreateAccountInput = {
  /** Nazwa konta po przycięciu spacji. */
  name: string;
  /** Adres wybranego avatara albo `null`, gdy użytkownik go nie wybrał. */
  avatarUri: string | null;
  /** Hasło do zapisania albo `null` dla konta bez hasła. */
  password: string | null;
  /** Włącza logowanie biometrią (tylko gdy ustawiono hasło, na telefonie). */
  biometric: boolean;
};

/**
 * Zamienia rzucony błąd na komunikat do wyświetlenia pod polem.
 *
 * @param error - Błąd złapany z funkcji walidujących.
 * @returns Treść błędu albo ogólny komunikat, gdy to nie jest `Error`.
 */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Nieprawidłowa wartość";
}

/**
 * Waliduje pola panelu zakładania konta.
 *
 * Nazwa jest sprawdzana zawsze, hasło i jego powtórzenie — tylko gdy
 * włączono `usePassword`. Błąd zgodności haseł trafia pod drugie pole,
 * a błąd długości pod pierwsze.
 *
 * @param values - Aktualne wartości pól formularza.
 * @returns Błędy przypisane do pól; pusty obiekt oznacza, że formularz można wysłać.
 */
export function validateCreateAccountForm(
  values: CreateAccountFormValues,
): CreateAccountFormErrors {
  const errors: CreateAccountFormErrors = {};

  try {
    validateUserName(values.name);
  } catch (error) {
    errors.name = messageOf(error);
  }

  if (values.usePassword) {
    try {
      // Długość sprawdzamy osobno, żeby błąd zgodności trafił pod drugie pole.
      validateNewPassword(values.password, values.password);
      if (values.password !== values.confirmation) {
        errors.confirmation = "Hasła nie są takie same";
      }
    } catch (error) {
      errors.password = messageOf(error);
    }
  }

  return errors;
}

/**
 * Sprawdza, czy wynik walidacji zawiera jakikolwiek błąd.
 *
 * @param errors - Wynik {@link validateCreateAccountForm}.
 * @returns `true`, gdy co najmniej jedno pole jest niepoprawne.
 */
export function hasFormErrors(errors: CreateAccountFormErrors): boolean {
  return Boolean(errors.name || errors.password || errors.confirmation);
}

/** Podpowiedź w pustym polu hasła, zgodna z minimalną długością hasła. */
export const PASSWORD_PLACEHOLDER = `Minimum ${PASSWORD_MIN_LENGTH} znaków`;
