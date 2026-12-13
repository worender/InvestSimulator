/**
 * Wibracje aplikacji.
 *
 * Cienka warstwa nad `expo-haptics`, która:
 * - dobiera odpowiednik wibracji dla Androida (`performAndroidHapticsAsync`)
 *   lub iOS (`selectionAsync` / `impactAsync` / `notificationAsync`),
 * - pomija web, gdzie wibracje nie są częścią doświadczenia aplikacji,
 * - ignoruje odrzucone obietnice, np. gdy system ma wyłączoną haptykę.
 *
 * @module src/haptics
 */

import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import type { NotificationVariant } from "./notificationBus";

/**
 * Uruchamia pojedyncze sprzężenie zwrotne, pomijając web i wyciszając błędy
 * platformy (np. wyłączony silnik haptyczny lub brak sprzętu).
 *
 * @param feedback Funkcja zwracająca obietnicę z `expo-haptics`.
 */
function run(feedback: () => Promise<void>): void {
  if (Platform.OS === "web") return;

  feedback().catch(() => undefined);
}

/** Odpowiednik wibracji Androida dla każdego stylu uderzenia z iOS. */
const ANDROID_IMPACTS: Record<
  Haptics.ImpactFeedbackStyle,
  Haptics.AndroidHaptics
> = {
  [Haptics.ImpactFeedbackStyle.Light]: Haptics.AndroidHaptics.Virtual_Key,
  [Haptics.ImpactFeedbackStyle.Medium]: Haptics.AndroidHaptics.Context_Click,
  [Haptics.ImpactFeedbackStyle.Heavy]: Haptics.AndroidHaptics.Long_Press,
  [Haptics.ImpactFeedbackStyle.Soft]: Haptics.AndroidHaptics.Keyboard_Press,
  [Haptics.ImpactFeedbackStyle.Rigid]: Haptics.AndroidHaptics.Keyboard_Release,
};

/**
 * Delikatne kliknięcie wyboru — zmiana zakładki, zakresu wykresu, interwału,
 * dźwigni, poziomu ryzyka lub świecy pod kursorem.
 */
export function hapticSelection(): void {
  run(() =>
    Platform.OS === "android"
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  );
}

/**
 * Podbija każdy styl uderzenia o jeden stopień, aby wibracje były wyraźnie
 * wyczuwalne. `Heavy` pozostaje najwyższym dostępnym poziomem.
 */
const BOOSTED_IMPACTS: Record<
  Haptics.ImpactFeedbackStyle,
  Haptics.ImpactFeedbackStyle
> = {
  [Haptics.ImpactFeedbackStyle.Soft]: Haptics.ImpactFeedbackStyle.Light,
  [Haptics.ImpactFeedbackStyle.Light]: Haptics.ImpactFeedbackStyle.Medium,
  [Haptics.ImpactFeedbackStyle.Medium]: Haptics.ImpactFeedbackStyle.Heavy,
  [Haptics.ImpactFeedbackStyle.Rigid]: Haptics.ImpactFeedbackStyle.Heavy,
  [Haptics.ImpactFeedbackStyle.Heavy]: Haptics.ImpactFeedbackStyle.Heavy,
};

/**
 * Uderzenie o wybranej sile — dla akcji, które powinny być wyczuwalne, ale
 * nie wymagają pełnego powiadomienia (np. dodanie do obserwowanych).
 *
 * Każdy styl jest podbijany o jeden stopień ({@link BOOSTED_IMPACTS}), więc
 * `Medium` daje efekt `Heavy`.
 *
 * @param style Siła uderzenia; domyślnie `Medium`.
 */
export function hapticImpact(
  style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Medium,
): void {
  const boosted = BOOSTED_IMPACTS[style];

  run(() =>
    Platform.OS === "android"
      ? Haptics.performAndroidHapticsAsync(ANDROID_IMPACTS[boosted])
      : Haptics.impactAsync(boosted),
  );
}

/** Lekkie uderzenie — drobne akcje, otwarcie lub zamknięcie panelu. */
export function hapticLight(): void {
  hapticImpact(Haptics.ImpactFeedbackStyle.Light);
}

/** Mocne uderzenie — złożenie zlecenia lub inna akcja o dużej wadze. */
export function hapticHeavy(): void {
  hapticImpact(Haptics.ImpactFeedbackStyle.Heavy);
}

/** Mocne, ostre uderzenie — potwierdzenie transakcji. */
export function hapticRigid(): void {
  hapticImpact(Haptics.ImpactFeedbackStyle.Rigid);
}

/** Miękkie uderzenie — subtelne zmiany i mniej istotne powiadomienia. */
export function hapticSoft(): void {
  hapticImpact(Haptics.ImpactFeedbackStyle.Soft);
}

/**
 * Odtwarza wibrację powiadomienia — na iOS wzorzec systemowy, a na Androidzie
 * krótki, wyraźny odpowiednik z silnika haptycznego.
 *
 * @param type Rodzaj powiadomienia z iOS.
 * @param android Rodzaj wibracji Androida.
 */
function notification(
  type: Haptics.NotificationFeedbackType,
  android: Haptics.AndroidHaptics,
): void {
  run(() =>
    Platform.OS === "android"
      ? Haptics.performAndroidHapticsAsync(android)
      : Haptics.notificationAsync(type),
  );
}

/** Sygnał poprawnego zakończenia akcji (zielone powiadomienie). */
export function hapticSuccess(): void {
  notification(
    Haptics.NotificationFeedbackType.Success,
    Haptics.AndroidHaptics.Confirm,
  );
}

/** Sygnał ostrzeżenia (żółte powiadomienie, np. brak środków). */
export function hapticWarning(): void {
  notification(
    Haptics.NotificationFeedbackType.Warning,
    Haptics.AndroidHaptics.Long_Press,
  );
}

/** Sygnał błędu (czerwone powiadomienie lub nieodwracalna akcja). */
export function hapticError(): void {
  notification(
    Haptics.NotificationFeedbackType.Error,
    Haptics.AndroidHaptics.Reject,
  );
}

/**
 * Dobiera wibrację do rodzaju powiadomienia wyświetlanego w aplikacji.
 *
 * `info` jest celowo bardzo subtelne — takie komunikaty pojawiają się
 * najczęściej i nie powinny dominować nad treścią.
 *
 * @param variant Rodzaj powiadomienia ({@link NotificationVariant}).
 */
export function hapticForNotification(variant: NotificationVariant): void {
  switch (variant) {
    case "success":
      hapticSuccess();
      return;
    case "error":
      hapticError();
      return;
    case "warning":
      hapticWarning();
      return;
    default:
      hapticSoft();
  }
}
