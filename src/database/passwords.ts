/**
 * Lokalne hasła kont w aplikacji.
 *
 * Hasło nie jest zapisywane wprost. W SecureStore pod kluczem
 * `investsimulator.password.<userId>` trzymany jest tekst `"<sól>:<skrót>"`,
 * gdzie skrót to SHA-256 z `"<sól>:<hasło>"`, a sól to losowy UUID.
 * Konto bez zapisanego hasła nie wymaga hasła przy logowaniu.
 *
 * **Błędy magazynu są traktowane bezpiecznie** (*fail closed*): gdy na telefonie
 * nie da się odczytać hasła, konto uznajemy za chronione i nie wpuszczamy bez
 * hasła. Wyjątkiem jest web, gdzie bezpiecznego magazynu nie ma w ogóle — tam
 * konta nie mają haseł.
 *
 * @module src/database/passwords
 */
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

/**
 * Klucz SecureStore z hasłem danego konta.
 *
 * @param userId Identyfikator użytkownika.
 * @returns Klucz, np. `"investsimulator.password.1"`.
 */
const passwordKey = (userId: number) => `investsimulator.password.${userId}`;

/**
 * Liczy skrót SHA-256 hasła z solą.
 *
 * @param password Hasło w postaci jawnej.
 * @param salt Sól (losowy UUID).
 * @returns Skrót w postaci szesnastkowej.
 */
async function hash(password: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${password}`,
  );
}

/**
 * Sprawdza, czy na tej platformie działa bezpieczny magazyn haseł. Na webie
 * hasła nie da się zapisać, więc formularze ukrywają wtedy opcję jego ustawienia.
 *
 * @returns `true`, gdy SecureStore jest dostępny.
 */
export async function isPasswordStorageAvailable(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Sprawdza, czy konto ma ustawione hasło.
 *
 * @param userId Identyfikator użytkownika.
 * @returns `true`, gdy hasło jest zapisane **albo nie da się tego odczytać**
 *   (błąd magazynu — konto traktujemy jak chronione); `false`, gdy hasła nie
 *   ma lub platforma nie ma bezpiecznego magazynu (web).
 */
export async function hasPassword(userId: number): Promise<boolean> {
  if (!(await isPasswordStorageAvailable())) return false;
  try {
    return Boolean(await SecureStore.getItemAsync(passwordKey(userId)));
  } catch {
    return true;
  }
}

/**
 * Ustawia lub zmienia hasło konta. Za każdym razem losowana jest nowa sól.
 *
 * @param userId Identyfikator użytkownika.
 * @param password Nowe hasło w postaci jawnej.
 * @throws Gdy SecureStore jest niedostępny.
 */
export async function setPassword(
  userId: number,
  password: string,
): Promise<void> {
  const salt = Crypto.randomUUID();
  const digest = await hash(password, salt);
  await SecureStore.setItemAsync(passwordKey(userId), `${salt}:${digest}`);
}

/**
 * Wynik sprawdzenia hasła ({@link checkPassword}):
 * - `"ok"` — hasło poprawne albo konto nie ma hasła,
 * - `"wrong"` — hasło błędne,
 * - `"unreadable"` — nie udało się odczytać zapisanego hasła (błąd magazynu
 *   lub uszkodzony zapis); dostęp i tak jest blokowany.
 */
export type PasswordCheckResult = "ok" | "wrong" | "unreadable";

/** Komunikat dla użytkownika, gdy zapisanego hasła nie da się odczytać. */
export const PASSWORD_UNREADABLE_MESSAGE =
  "Nie udało się odczytać hasła tego konta. Spróbuj ponownie za chwilę.";

/**
 * Sprawdza hasło konta i rozróżnia hasło błędne od błędu odczytu, żeby
 * ekrany mogły pokazać właściwy komunikat.
 *
 * @param userId Identyfikator użytkownika.
 * @param password Wpisane hasło.
 * @returns Wynik sprawdzenia — patrz {@link PasswordCheckResult}.
 */
export async function checkPassword(
  userId: number,
  password: string,
): Promise<PasswordCheckResult> {
  if (!(await isPasswordStorageAvailable())) return "ok";

  let stored: string | null;
  try {
    stored = await SecureStore.getItemAsync(passwordKey(userId));
  } catch {
    return "unreadable";
  }
  if (!stored) return "ok";

  const [salt, digest] = stored.split(":");
  if (!salt || !digest) return "unreadable";

  try {
    const candidate = await hash(password, salt);
    return candidate === digest ? "ok" : "wrong";
  } catch {
    return "unreadable";
  }
}

/**
 * Sprawdza, czy podane hasło jest poprawne dla konta.
 *
 * @param userId Identyfikator użytkownika.
 * @param password Wpisane hasło.
 * @returns `true`, gdy hasło się zgadza lub konto nie ma hasła; `false`, gdy
 *   hasło jest błędne albo nie da się go odczytać (patrz {@link checkPassword}).
 */
export async function verifyPassword(
  userId: number,
  password: string,
): Promise<boolean> {
  return (await checkPassword(userId, password)) === "ok";
}

/**
 * Usuwa hasło konta — logowanie nie będzie go wymagać. Błąd magazynu jest ignorowany.
 *
 * @param userId Identyfikator użytkownika.
 */
export async function clearPassword(userId: number): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(passwordKey(userId));
  } catch {
    // Brak magazynu bezpiecznego
  }
}
