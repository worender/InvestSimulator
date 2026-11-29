import { describe, expect, it } from "@jest/globals";

import {
  hasFormErrors,
  validateCreateAccountForm,
  type CreateAccountFormValues,
} from "../createAccountForm";

const base: CreateAccountFormValues = {
  name: "Inwestor Łukasz",
  usePassword: false,
  password: "",
  confirmation: "",
};

describe("validateCreateAccountForm", () => {
  it("przepuszcza poprawne konto bez hasła", () => {
    const errors = validateCreateAccountForm(base);
    expect(errors).toEqual({});
    expect(hasFormErrors(errors)).toBe(false);
  });

  it("ignoruje pola hasła, gdy hasło jest wyłączone", () => {
    expect(
      validateCreateAccountForm({ ...base, password: "x", confirmation: "y" }),
    ).toEqual({});
  });

  it("zgłasza pustą nazwę", () => {
    const errors = validateCreateAccountForm({ ...base, name: "  " });
    expect(errors.name).toBe("Nazwa konta jest wymagana");
    expect(hasFormErrors(errors)).toBe(true);
  });

  it("zgłasza niedozwolone znaki w nazwie", () => {
    expect(
      validateCreateAccountForm({ ...base, name: "Jan<script>" }).name,
    ).toBeDefined();
  });

  it("zgłasza za krótkie hasło pod polem hasła", () => {
    const errors = validateCreateAccountForm({
      ...base,
      usePassword: true,
      password: "abc",
      confirmation: "abc",
    });
    expect(errors.password).toContain("co najmniej");
    expect(errors.confirmation).toBeUndefined();
  });

  it("zgłasza niezgodne hasła pod polem powtórzenia", () => {
    const errors = validateCreateAccountForm({
      ...base,
      usePassword: true,
      password: "tajne123",
      confirmation: "tajne12",
    });
    expect(errors.password).toBeUndefined();
    expect(errors.confirmation).toBe("Hasła nie są takie same");
  });

  it("przepuszcza poprawne hasło", () => {
    expect(
      validateCreateAccountForm({
        ...base,
        usePassword: true,
        password: "tajne123",
        confirmation: "tajne123",
      }),
    ).toEqual({});
  });

  it("zgłasza błędy nazwy i hasła jednocześnie", () => {
    const errors = validateCreateAccountForm({
      name: "",
      usePassword: true,
      password: "a",
      confirmation: "a",
    });
    expect(errors.name).toBeDefined();
    expect(errors.password).toBeDefined();
  });
});
