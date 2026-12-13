/**
 * Wspólne nadpisania stylu dla małych okien (potwierdzenia, komunikaty)
 * w wersji webowej. Komponent zostawia swój mobilny układ i na szerokim
 * ekranie dokłada te style, np. `[styles.card, isWeb && webDialogStyles.card]`.
 *
 * Efekt: okno jak na stronie internetowej — tekst wyrównany do lewej,
 * bez dużej okrągłej ikony, niewielkie zaokrąglenia i kompaktowe przyciski
 * w jednym rzędzie po prawej.
 *
 * @module src/components/web/webDialogStyles
 */

import { StyleSheet, type ViewStyle } from "react-native";
import { useTheme } from "../../theme";
import { WEB_DIALOG, webDialogShadow } from "./webDialogBase";

/** Style nakładane na mobilne okna na szerokim ekranie w przeglądarce. */
export const webDialogStyles = StyleSheet.create({
  /** Tło pod oknem — bez rozmycia, tylko przyciemnienie z motywu. */
  backdrop: {
    paddingHorizontal: WEB_DIALOG.viewportMargin,
  },
  /**
   * Klikalna warstwa tła (zamyka okno) — zwykły kursor zamiast „rączki”.
   * Razem z `tabIndex={-1}` na Pressable: tło nie rozjaśnia się po najechaniu.
   */
  backdropPress: {
    cursor: "auto",
  },
  card: {
    maxWidth: 440,
    borderRadius: WEB_DIALOG.radius,
    borderWidth: 1,
    padding: WEB_DIALOG.paddingX,
    alignItems: "stretch",
    shadowOpacity: 0,
    elevation: 0,
  },
  /** Ukrywa element (np. dużą okrągłą ikonę nad tytułem). */
  hidden: {
    display: "none",
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0,
    textAlign: "left",
    marginBottom: 8,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "left",
  },
  /** Ramki i wyróżnione pola w treści. */
  box: {
    borderRadius: WEB_DIALOG.controlRadius,
  },
  actions: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 12,
  },
  /** Gdy w kodzie mobilnym przycisk główny jest pierwszy (kolumna). */
  actionsPrimaryLast: {
    flexDirection: "row-reverse",
    justifyContent: "flex-start",
  },
  button: {
    // Nadpisuje mobilne `flex: 1` — przycisk ma szerokość swojej treści.
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
    height: 32,
    minWidth: 72,
    paddingVertical: 0,
    paddingHorizontal: 14,
    borderRadius: WEB_DIALOG.controlRadius,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: "500",
  },
  /**
   * Główny przycisk na końcu treści okna (np. „Dodaj portfel”) — zamiast
   * pełnej szerokości: dopasowany do etykiety i wyrównany do prawej.
   */
  submit: {
    alignSelf: "flex-end",
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
    height: 36,
    minWidth: 96,
    paddingHorizontal: 16,
    borderRadius: WEB_DIALOG.controlRadius,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  submitText: {
    fontSize: 14,
    fontWeight: "600",
  },
});

/** Kolory okna na webie: tło i ramka z motywu oraz cień. */
export function useWebDialogCardColors(): ViewStyle {
  const { colors, mode } = useTheme();
  return {
    backgroundColor: colors.background,
    borderColor: colors.border,
    ...webDialogShadow(mode),
  };
}

/** Przyciemnienie tła z motywu (zamiast rozmycia). */
export function useWebDialogBackdropColor(): ViewStyle {
  const { colors } = useTheme();
  return { backgroundColor: colors.backdrop };
}

/** Przycisk drugorzędny (np. „Anuluj”) — tło i ramka z motywu. */
export function useWebSecondaryButtonColors(): ViewStyle {
  const { colors } = useTheme();
  return {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  };
}
