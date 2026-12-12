import {
  PASSWORD_MIN_LENGTH,
  validateNewPassword,
  validateUserName,
} from "../../database/checkSecurityParam";

export type CreateAccountFormValues = {
  name: string;
  usePassword: boolean;
  password: string;
  confirmation: string;
};

export type CreateAccountFormErrors = {
  name?: string;
  password?: string;
  confirmation?: string;
};

// Dane przekazywane dalej po pozytywnej walidacji formularza.
export type CreateAccountInput = {
  name: string;
  avatarUri: string | null;
  password: string | null;
  /** Włącza logowanie biometrią (tylko gdy ustawiono hasło, na telefonie). */
  biometric: boolean;
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Nieprawidłowa wartość";
}

// Waliduje pola panelu zakładania konta. Zwraca błędy przypisane do pól —
// pusty obiekt oznacza, że formularz można wysłać.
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

export function hasFormErrors(errors: CreateAccountFormErrors): boolean {
  return Boolean(errors.name || errors.password || errors.confirmation);
}

export const PASSWORD_PLACEHOLDER = `Minimum ${PASSWORD_MIN_LENGTH} znaków`;
