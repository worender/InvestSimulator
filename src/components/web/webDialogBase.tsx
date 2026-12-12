/**
 * Podstawy wyglądu okien na webie: stałe stylu, wykrywanie szerokiego ekranu
 * w przeglądarce i przyciski z ikoną w nagłówku.
 *
 * Osobny moduł bez zależności od `notifications`, żeby karta powiadomienia
 * mogła z niego korzystać bez zależności cyklicznej
 * (`WebDialog` → `notifications` → `NotificationCard`).
 *
 * @module src/components/web/webDialogBase
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { useState } from "react";
import { Pressable, StyleSheet, type ViewStyle } from "react-native";
import { useTheme } from "../../theme";
import { useLayoutMode } from "../../useLayoutMode";

/** Szerokości okien dialogowych (px). */
export const WEB_DIALOG_WIDTHS = {
  sm: 420,
  md: 560,
  lg: 760,
  xl: 1040,
} as const;

/** Rozmiar okna — klucz {@link WEB_DIALOG_WIDTHS}. */
export type WebDialogSize = keyof typeof WEB_DIALOG_WIDTHS;

/** Wspólne wartości stylu okien na webie. */
export const WEB_DIALOG = {
  radius: 12,
  controlRadius: 6,
  /** Odstęp okna od krawędzi przeglądarki. */
  viewportMargin: 32,
  paddingX: 24,
  enterMs: 140,
  exitMs: 100,
} as const;

/**
 * Czy okienka mają wyglądać jak na stronie internetowej (web, szerokość
 * ≥ 768 px). Na telefonie i w wąskim oknie przeglądarki zwraca `false` —
 * wtedy zostają mobilne arkusze.
 */
export function useWebDialog(): boolean {
  return !useLayoutMode().isMobile;
}

/** Cień okna dopasowany do motywu (jak nakładki w GitHubie). */
export function webDialogShadow(mode: "dark" | "light"): ViewStyle {
  return {
    boxShadow:
      mode === "dark"
        ? "0 16px 40px rgba(1, 4, 9, 0.6)"
        : "0 12px 32px rgba(31, 35, 40, 0.18)",
  };
}

/**
 * Mały przycisk z ikoną w nagłówku okna (np. „×”, zakładka), podświetlany
 * po najechaniu myszą.
 */
export function WebDialogIconButton({
  icon,
  label,
  onPress,
  active = false,
  activeColor,
  role = "button",
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  /** Wyróżnia ikonę kolorem akcentu (np. zapisany artykuł). */
  active?: boolean;
  /** Kolor wyróżnionej ikony (domyślnie kolor akcentu). */
  activeColor?: string;
  role?: "button" | "link";
}) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole={role}
      accessibilityLabel={label}
      style={[
        styles.iconButton,
        hovered && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Ionicons
        name={icon}
        size={18}
        color={
          active
            ? (activeColor ?? colors.accent)
            : hovered
              ? colors.text
              : colors.textMuted
        }
      />
    </Pressable>
  );
}

/** Przycisk „×” zamykający okno. */
export function WebDialogCloseButton({
  onPress,
  label = "Zamknij",
}: {
  onPress: () => void;
  label?: string;
}) {
  return <WebDialogIconButton icon="close" label={label} onPress={onPress} />;
}

const styles = StyleSheet.create({
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: WEB_DIALOG.controlRadius,
    alignItems: "center",
    justifyContent: "center",
  },
});
