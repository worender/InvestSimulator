/**
 * Wspólny popup menu wyświetlany pod nagłówkiem panelu.
 *
 * @module src/components/HeaderMenu
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { PANEL_HEADER_HEIGHT } from "./PanelHeader";
import { useWebDialog, WEB_DIALOG } from "./web/WebDialog";
import { useWebDialogCardColors } from "./web/webDialogStyles";

/**
 * Właściwości {@link HeaderMenu}.
 * @inline
 */
type HeaderMenuProps = {
  /** Wywoływane po zakończeniu animacji zamykania popupu. */
  onClose: () => void;
  /** Etykieta dostępności przycisku zamykającego menu przez tło. */
  closeLabel?: string;
  /** Zawartość popupu; funkcja otrzymuje animowane zamknięcie menu. */
  children: (close: () => void) => ReactNode;
};

/**
 * Właściwości {@link HeaderMenuRow}.
 * @inline
 */
type HeaderMenuRowProps = {
  /** Ikona Ionicons wyświetlana przy etykiecie. */
  icon: keyof typeof Ionicons.glyphMap;
  /** Tekst akcji. */
  label: string;
  /** Akcja wykonywana po naciśnięciu wiersza. */
  onPress: () => void;
  /** Kolor akcji; `negative` oznacza działanie destrukcyjne. */
  tone?: "default" | "negative";
  /** Czy wiersz nie ma dolnej linii oddzielającej. */
  last?: boolean;
  /** Czy wiersz ma być wizualnie przygaszony. */
  dimmed?: boolean;
};

/**
 * Wspólny popup pod nagłówkiem panelu z tłem i animacją zamykania.
 *
 * @param props Właściwości popupu.
 */
export function HeaderMenu({
  onClose,
  closeLabel = "Zamknij menu",
  children,
}: HeaderMenuProps) {
  const { colors, mode } = useTheme();
  const isWeb = useWebDialog();
  const webCard = useWebDialogCardColors();
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const progress = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress]);

  const close = () => {
    Animated.timing(progress, {
      toValue: 0,
      duration: 140,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onClose();
    });
  };

  const cardWidth = Math.min(width - 40, 320);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.backdrop,
          isWeb && styles.backdropWeb,
          { opacity: progress },
        ]}
      >
        <Pressable
          style={[
            StyleSheet.absoluteFill,
            isWeb && styles.backdropPressWeb,
          ]}
          tabIndex={isWeb ? -1 : undefined}
          onPress={close}
          accessibilityLabel={closeLabel}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.card,
          {
            top: top + PANEL_HEADER_HEIGHT + 6,
            right: 20,
            width: cardWidth,
            backgroundColor:
              mode === "dark"
                ? "rgba(22, 27, 34, 0.98)"
                : "rgba(255, 255, 255, 0.99)",
            borderColor: colors.borderGlass,
            opacity: progress,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-10, 0],
                }),
              },
              {
                scale: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.96, 1],
                }),
              },
            ],
          },
          isWeb && [styles.cardWeb, webCard],
        ]}
      >
        {children(close)}
      </Animated.View>
    </View>
  );
}

/**
 * Pojedynczy wiersz akcji w popupie nagłówka.
 *
 * @param props Właściwości wiersza.
 */
export function HeaderMenuRow({
  icon,
  label,
  onPress,
  tone = "default",
  last = false,
  dimmed = false,
}: HeaderMenuRowProps) {
  const { colors } = useTheme();
  const isWeb = useWebDialog();
  const [hovered, setHovered] = useState(false);
  const tint = tone === "negative" ? colors.negative : colors.accent;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: dimmed }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomColor: colors.borderGlass,
          borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
          opacity: pressed ? 0.65 : dimmed ? 0.45 : 1,
        },
        isWeb && hovered && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Ionicons name={icon} size={19} color={tint} />
      <Text
        style={[
          styles.rowLabel,
          { color: tone === "negative" ? colors.negative : colors.text },
        ]}
      >
        {label}
      </Text>
      {tone === "negative" ? null : (
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: "rgba(0, 0, 0, 0.16)",
  },
  backdropWeb: {
    backgroundColor: "transparent",
  },
  backdropPressWeb: {
    cursor: "auto",
  },
  cardWeb: {
    borderRadius: WEB_DIALOG.radius,
    borderWidth: 1,
    shadowOpacity: 0,
    elevation: 0,
  },
  card: {
    position: "absolute",
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 24,
    elevation: 16,
    zIndex: 30,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
});
