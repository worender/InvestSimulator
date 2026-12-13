/**
 * Animowany przełącznik włącz/wyłącz.
 *
 * @module src/components/settings/SettingsToggle
 */

import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Reanimated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { hapticSelection } from "../../haptics";
import { useTheme } from "../../theme";

/**
 * Właściwości {@link SettingsToggle}.
 * @inline
 */
type SettingsToggleProps = {
  /** Czy włączony. */
  value: boolean;
  /** Wywoływane z nową wartością po naciśnięciu. */
  onChange: (value: boolean) => void;
  /** Wyłączony (bez reakcji). */
  disabled?: boolean;
  /** Etykieta dla czytników ekranu. */
  accessibilityLabel: string;
};

/**
 * Przełącznik w kolorach motywu z animacją przesunięcia (190 ms). Komponent kontrolowany.
 *
 * @param props Właściwości komponentu.
 */
export function SettingsToggle({
  value,
  onChange,
  disabled = false,
  accessibilityLabel,
}: SettingsToggleProps) {
  const { colors } = useTheme();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(value ? 1 : 0, {
      duration: 190,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, value]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 2 + progress.value * 18 }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        hapticSelection();
        onChange(!value);
      }}
      hitSlop={8}
      style={styles.hitArea}
    >
      <View
        style={[
          styles.track,
          {
            backgroundColor: value ? colors.accent : colors.surfaceMuted,
            opacity: disabled ? 0.45 : 1,
          },
        ]}
      >
        <Reanimated.View
          style={[
            styles.thumb,
            {
              backgroundColor: value ? "#ffffff" : colors.textMuted,
            },
            thumbStyle,
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hitArea: { paddingVertical: 4 },
  track: {
    width: 42,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
});
