/**
 * Webowa implementacja animowanego ekranu oczekiwania z wykresem postępu.
 *
 * @module src/components/LoadingScreen.web
 */

import { useCallback, useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import Animated, {
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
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
  /** Funkcja wywoływana po zakończeniu animacji końcowej. */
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

const EMPTY_PROMISES: readonly Promise<unknown>[] = [];
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const CHART_PATH = "M12 100 L72 72 L130 88 L188 42 L248 64";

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
  promises = EMPTY_PROMISES,
  onFinished,
  timeoutMs = 60_000,
  finishDurationMs = 400,
}: LoadingScreenProps) {
  const { colors } = useTheme();
  const progress = useSharedValue(0);
  const finishStarted = useSharedValue(false);
  const activeRef = useRef(true);

  const finishCallback = useCallback(() => {
    if (activeRef.current) onFinished?.();
  }, [onFinished]);

  useEffect(() => {
    if (promises.length === 0) return;

    activeRef.current = true;
    progress.value = 0;
    finishStarted.value = false;

    let timerId: ReturnType<typeof setTimeout>;

    const finishLoading = () => {
      if (finishStarted.value) return;
      finishStarted.value = true;
      clearTimeout(timerId);
      cancelAnimation(progress);
      progress.value = withTiming(1, { duration: finishDurationMs }, (finished) => {
        if (finished) runOnJS(finishCallback)();
      });
    };

    timerId = setTimeout(finishLoading, timeoutMs);
    progress.value = withTiming(1, { duration: timeoutMs });

    void Promise.allSettled(promises).then(finishLoading);

    return () => {
      activeRef.current = false;
      clearTimeout(timerId);
      cancelAnimation(progress);
    };
  }, [
    finishCallback,
    finishDurationMs,
    finishStarted,
    promises,
    progress,
    timeoutMs,
  ]);

  const pathProps = useAnimatedProps(() => ({
    strokeDashoffset: interpolate(progress.value, [0, 1], [265, 0]),
  }));

  const outerGlowProps = useAnimatedProps(() => ({
    cx: interpolate(progress.value, [0, 0.25, 0.5, 0.75, 1], [12, 72, 130, 188, 248]),
    cy: interpolate(progress.value, [0, 0.25, 0.5, 0.75, 1], [100, 72, 88, 42, 64]),
    opacity: 0.18,
  }));

  const innerGlowProps = useAnimatedProps(() => ({
    cx: interpolate(progress.value, [0, 0.25, 0.5, 0.75, 1], [12, 72, 130, 188, 248]),
    cy: interpolate(progress.value, [0, 0.25, 0.5, 0.75, 1], [100, 72, 88, 42, 64]),
    opacity: 0.35,
  }));

  const dotProps = useAnimatedProps(() => ({
    cx: interpolate(progress.value, [0, 0.25, 0.5, 0.75, 1], [12, 72, 130, 188, 248]),
    cy: interpolate(progress.value, [0, 0.25, 0.5, 0.75, 1], [100, 72, 88, 42, 64]),
    opacity: 1,
  }));

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Svg width={260} height={130}>
        <Path
          d={CHART_PATH}
          fill="none"
          stroke={colors.border}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <AnimatedPath
          d={CHART_PATH}
          fill="none"
          stroke={colors.accent}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="265 265"
          animatedProps={pathProps}
        />

        <AnimatedCircle
          r={9}
          fill={colors.accent}
          animatedProps={outerGlowProps}
        />
        <AnimatedCircle
          r={5}
          fill={colors.accent}
          animatedProps={innerGlowProps}
        />
        <AnimatedCircle
          r={2}
          fill={colors.accent}
          animatedProps={dotProps}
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