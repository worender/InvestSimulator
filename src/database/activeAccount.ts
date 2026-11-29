import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const ACTIVE_ACCOUNT_KEY = "investsimulator.activeAccountId";
const LOGGED_IN_KEY = "investsimulator.loggedIn";

// SecureStore nie działa na webie — tam ID aktywnego konta i stan logowania
// trzymamy w localStorage (to nie są dane wrażliwe). Bez tego po odświeżeniu
// strony aplikacja zawsze wracała na konto nr 1, a jego ustawienia (np. kolor)
// wyglądały, jakby zmiany na innym koncie się nie zapisały.
// Każde wywołanie ma bezpieczny fallback — aplikacja nadal działa na koncie domyślnym.
async function safeGet(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web")
      return globalThis.localStorage?.getItem(key) ?? null;
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function safeSet(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Brak magazynu nie powinien blokować ustawień.
  }
}

export async function getActiveAccountId(): Promise<number> {
  const stored = await safeGet(ACTIVE_ACCOUNT_KEY);
  const parsed = Number(stored);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export async function setActiveAccountId(userId: number): Promise<void> {
  await safeSet(ACTIVE_ACCOUNT_KEY, String(userId));
}

export async function getLoggedIn(): Promise<boolean> {
  const stored = await safeGet(LOGGED_IN_KEY);
  return stored !== "0";
}

export async function setLoggedIn(value: boolean): Promise<void> {
  await safeSet(LOGGED_IN_KEY, value ? "1" : "0");
}
