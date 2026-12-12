/**
 * Animowany ekran oczekiwania z wykresem postępu.
 *
 * @module src/components/LoadingScreen
 */

import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../theme";

/**
 * Właściwości komponentu {@link LoadingScreen}.
 *
 * @inline
 */
type LoadingScreenProps = {
  /**
   * Operacje, na które komponent ma czekać. Ekran kończy oczekiwanie po
   * rozstrzygnięciu wszystkich obietnic — zarówno spełnionych, jak i odrzuconych.
   * Pusta tablica wyłącza animację i nie powoduje wywołania `onFinished`.
   */
  promises?: readonly Promise<unknown>[];
  /**
   * Funkcja wywoływana po zakończeniu animacji końcowej. 
   */
  onFinished?: () => void;
  /**
   * Maksymalny czas oczekiwania na operacje przed rozpoczęciem animacji końcowej,
   * w milisekundach. Domyślnie `60000`.
   */
  timeoutMs?: number;
  /**
   * Czas trwania animacji końcowej po rozstrzygnięciu wszystkich operacji
   * lub upływie limitu czasu, w milisekundach. Domyślnie `400`.
   */
  finishDurationMs?: number;
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Wyświetla animowany wykres podczas oczekiwania na zakończenie operacji.
 *
 * Animacja kończy się po rozstrzygnięciu wszystkich obietnic z `promises`
 * albo po upływie `timeoutMs`. Odrzucenie obietnicy również jest traktowane
 * jako jej rozstrzygnięcie. Gdy `promises` jest puste, komponent nie uruchamia
 * animacji ani nie wywołuje `onFinished`.
 *
 * Po zakończeniu animacji końcowej wywoływane jest `onFinished`; komponent
 * pozostaje widoczny, dopóki rodzic go nie ukryje lub nie odmontuje.
 *
 * @param props Właściwości komponentu.
 */
export function LoadingScreen({
  promises = [],
  onFinished,
  timeoutMs = 60_000,
  finishDurationMs = 400,
}: LoadingScreenProps) {
  const { colors } = useTheme();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (promises.length === 0) return;

    let active = true;
    let timerAnimation: Animated.CompositeAnimation | null = null;
    let finishAnimation: Animated.CompositeAnimation | null = null;
    progress.setValue(0);

    const finishLoading = () => {
      if (!active) return;

      timerAnimation?.stop();
      finishAnimation?.stop();
      finishAnimation = Animated.timing(progress, {
        toValue: 1,
        duration: finishDurationMs,
        useNativeDriver: false,
      });

      finishAnimation.start(({ finished }) => {
        if (!active) return;
        active = false;
        clearTimeout(timeoutId);
        if (finished) onFinished?.();
      });
    };

    const timeoutId = setTimeout(finishLoading, timeoutMs);

    timerAnimation = Animated.timing(progress, {
      toValue: 1,
      duration: timeoutMs,
      useNativeDriver: false,
    });
    timerAnimation.start();

    void Promise.allSettled(promises).then(() => {
      if (active) finishLoading();
    });

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [promises, onFinished, progress, timeoutMs, finishDurationMs]);

  const opacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1],
  });

  const dotX = progress.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [12, 72, 130, 188, 248],
  });

  const dotY = progress.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [100, 72, 88, 42, 64],
  });

  const glowOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.18, 0.18],
  });

  const innerGlowOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.35],
  });

  const chartPath = "M12 100 L72 72 L130 88 L188 42 L248 64";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Svg width={260} height={130}>
        <Path
          d={chartPath}
          fill="none"
          stroke={colors.border}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <AnimatedPath
          d={chartPath}
          fill="none"
          stroke={colors.accent}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="265 265"
          strokeDashoffset={progress.interpolate({
            inputRange: [0, 1],
            outputRange: [265, 0],
          })}
          opacity={opacity}
        />

        <AnimatedCircle
          cx={dotX}
          cy={dotY}
          r={9}
          fill={colors.accent}
          opacity={glowOpacity}
        />

        <AnimatedCircle
          cx={dotX}
          cy={dotY}
          r={5}
          fill={colors.accent}
          opacity={innerGlowOpacity}
        />

        <AnimatedCircle
          cx={dotX}
          cy={dotY}
          r={2}
          fill={colors.accent}
          opacity={opacity}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
