/**
 * Kursor i elementy rysujące wykresu świecowego `react-native-wagmi-charts`.
 *
 * @module src/components/CandleHoverCrosshair
 */

import { useContext, useMemo, type ComponentProps, type ReactNode } from 'react';
import { Platform, StyleSheet, type GestureResponderEvent, type PointerEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Line, Rect } from 'react-native-svg';
import {
  CandlestickChart,
  CandlestickChartCrosshairTooltipContext,
  CandlestickChartDimensionsContext,
} from 'react-native-wagmi-charts';
import { hapticSelection } from '../haptics';
import { snapCursorToCandle, type CandleCursorChart } from './candleCursor';

/** Właściwości `CandlestickChart.Candles` z wagmi. */
type CandlesProps = ComponentProps<typeof CandlestickChart.Candles>;
/**
 * Rysuje knot świecy jako zwykłe `<Line>` (do `CandlestickChart.Candles renderLine`).
 *
 * wagmi przekazuje do elementów SVG swoje pomocnicze propsy (`useAnimations`,
 * `candle`), które na webie trafiają do DOM i wywołują błąd Reacta. Animacji
 * świec i tak nie używamy, więc te propsy są odrzucane.
 */
export const renderCandleLine: NonNullable<CandlesProps['renderLine']> = ({ useAnimations, candle, ...props }) => <Line {...props} />;
/** Rysuje korpus świecy jako zwykłe `<Rect>` (do `renderRect`); patrz {@link renderCandleLine}. */
export const renderCandleRect: NonNullable<CandlesProps['renderRect']> = ({ useAnimations, candle, ...props }) => <Rect {...props} />;

/** Właściwości `VerticalDashedLine`: kolor i wymiary SVG. */
type VerticalDashedLineProps = { color?: string; height: number };
/**
 * Pionowa przerywana linia kursora w SVG o jawnych wymiarach.
 *
 * `CandlestickChart.Line` z wagmi nadaje `<Svg>` tylko styl `absoluteFill`. Na webie
 * to nie rozciąga elementu SVG, który dostaje domyślne 300×150 px, więc linia
 * była ucinana.
 *
 * @param props Właściwości linii.
 */
function VerticalDashedLine({ color = 'gray', height }: VerticalDashedLineProps) {
  return (
    <Svg width={2} height={height} style={styles.line}>
      <Line x1={0} y1={0} x2={0} y2={height} strokeWidth={2} stroke={color} strokeDasharray="6 6" />
    </Svg>
  );
}

/**
 * Właściwości kursora wykresu.
 * @inline
 */
type CrosshairProps = {
  /** Kolor linii kursora (domyślnie szary). */
  color?: string;
  /** Czas przytrzymania palca przed pokazaniem kursora (tylko telefon; na webie kursor pokazuje najechanie myszą). */
  minDurationMs?: number;
  /** Zawartość, zwykle `CandlestickChart.Tooltip`. */
  children?: ReactNode;
};

/**
 * Kursor wykresu świecowego: **tylko pionowa linia**, przyklejona do środka świecy
 * pod palcem lub myszą, bez poziomej linii pomocniczej.
 *
 * - **web** — pokazuje się po najechaniu myszą i znika po jej opuszczeniu wykresu;
 * - **telefon** — pokazuje się po przytrzymaniu palca (`minDurationMs`) i podąża
 *   za palcem do jego podniesienia.
 *
 * Dymek (`children`, zwykle `CandlestickChart.Tooltip`) stoi tuż przy linii, na
 * wysokości ceny zamknięcia wskazanej świecy, po stronie z większą ilością miejsca.
 * Kursor zasila wspólny stan wykresu wagmi (`currentX`, `currentY`,
 * `currentIndex`), dzięki czemu data pod wykresem (`DatetimeText`) i
 * `onCurrentIndexChange` działają bez zmian. Na telefonie każde przejście
 * kursora na kolejną świecę daje delikatną wibrację.
 *
 * @param props Właściwości komponentu.
 */
export function ChartCrosshair({ color, minDurationMs = 0, children }: CrosshairProps) {
  const { width, height } = useContext(CandlestickChartDimensionsContext);
  const { currentX, currentY, currentIndex, step, data, domain } = CandlestickChart.useChart();
  const tooltipPosition = useSharedValue<'left' | 'right'>('left');
  const opacity = useSharedValue(0);
  const hapticIndex = useSharedValue(-1);

  // Zwykły obiekt (bez tablicy świec), żeby dało się go przekazać do workletu gestu.
  const chart = useMemo<CandleCursorChart>(
    () => ({
      width,
      height,
      step,
      closes: data.map((candle) => candle.close),
      domain: [Math.min(...domain), Math.max(...domain)],
    }),
    [width, height, step, data, domain],
  );

  const moveTo = (x: number) => {
    'worklet';
    const cursor = snapCursorToCandle(x, chart);
    if (!cursor) return;
    // W dymku przesuniętym do linii (patrz `tooltipDimensions`) wagmi „left” = na prawo od linii.
    tooltipPosition.set(cursor.tooltipSide === 'right' ? 'left' : 'right');
    currentX.set(cursor.x);
    currentY.set(cursor.y);
    currentIndex.set(cursor.index);
    opacity.set(1);
    if (hapticIndex.get() !== cursor.index) {
      hapticIndex.set(cursor.index);
      runOnJS(hapticSelection)();
    }
  };

  const hide = () => {
    'worklet';
    opacity.set(0);
    hapticIndex.set(-1);
    currentY.set(-1);
    currentX.set(-1);
    currentIndex.set(-1);
  };

  const showAtPointer = (event: PointerEvent | GestureResponderEvent) => {
    // Na webie currentTarget to element DOM nakładki; liczymy pozycję względem niego
    const rect = (event.currentTarget as unknown as HTMLElement).getBoundingClientRect();
    const { clientX } = event.nativeEvent as unknown as { clientX: number };
    moveTo(clientX - rect.left);
  };

  const longPress = Gesture.LongPress()
    .minDuration(minDurationMs)
    .maxDistance(999999)
    .onStart((event) => {
      'worklet';
      moveTo(event.x);
    })
    .onTouchesMove((event) => {
      'worklet';
      const touch = event.allTouches[0];
      if (opacity.get() === 1 && touch) moveTo(touch.x);
    })
    .onFinalize(() => {
      'worklet';
      hide();
    });

  const vertical = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: currentX.get() }],
  }));
  const tooltip = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: currentX.get() }, { translateY: currentY.get() }],
  }));
  // `CandlestickChart.Tooltip` ustawia się przy lewej (`left: xGutter`) albo prawej
  // (`left: width - szerokość - xGutter`) krawędzi wykresu. Kontener dymka jest
  // przesunięty do linii, a szerokość 0 sprawia, że te pozycje wypadają tuż po
  // prawej albo po lewej stronie linii zamiast przy krawędziach wykresu.
  const tooltipDimensions = useMemo(() => ({ width: 0, height }), [height]);

  const content = (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, vertical]}>
        <VerticalDashedLine color={color} height={height} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, tooltip]}>
        <CandlestickChartDimensionsContext.Provider value={tooltipDimensions}>
          <CandlestickChartCrosshairTooltipContext.Provider value={{ position: tooltipPosition }}>
            {children}
          </CandlestickChartCrosshairTooltipContext.Provider>
        </CandlestickChartDimensionsContext.Provider>
      </Animated.View>
    </>
  );

  if (Platform.OS === 'web') {
    return (
      <Animated.View style={StyleSheet.absoluteFill} onPointerMove={showAtPointer} onPointerLeave={() => hide()}>
        {content}
      </Animated.View>
    );
  }

  return (
    <GestureDetector gesture={longPress}>
      <Animated.View style={StyleSheet.absoluteFill}>{content}</Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // overflow: visible, żeby kreska przy samej krawędzi (x = 0) nie była przycięta do połowy grubości
  line: { position: 'absolute', top: 0, left: 0, overflow: 'visible' },
});
