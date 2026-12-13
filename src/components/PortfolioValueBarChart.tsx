/**
 * Wykres słupkowy dziennego wyniku portfela z podglądem wartości po
 * przytrzymaniu słupka (telefon) lub najechaniu kursorem (web).
 *
 * @module src/components/PortfolioValueBarChart
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  type PointerEvent,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  getPortfolioSnapshots,
  type PortfolioSnapshot,
} from "../database/database";
import { useDisplayCurrency } from "../displayCurrency";
import { hapticSelection } from "../haptics";
import {
  createRandomPortfolioSnapshots,
  getPortfolioSnapshotPoints,
  getSnapshotRangeForCount,
} from "../portfolio/portfolioSnapshotChart";
import type { Portfolio } from "../portfolio/types";
import { useTheme } from "../theme";

/** Liczba milisekund w jednym dniu. */
const DAY_MS = 86_400_000;
/**
 * Tymczasowy przełącznik podglądu: liczba generuje wskazaną liczbę mockowych
 * snapshotów, a `null` przywraca dane pobierane z bazy.
 */
const MOCK_SNAPSHOT_COUNT: number | null = null;

/** Pusta lista snapshotów używana do czasu wczytania danych. */
const EMPTY_SNAPSHOTS: PortfolioSnapshot[] = [];

/** Czas przytrzymania słupka przed pokazaniem jego wyniku (ms). */
const BAR_LONG_PRESS_DELAY_MS = 320;
/** Odstęp między słupkami (px). */
const BARS_GAP = 3;
/** Czy interfejs działa w przeglądarce (najechanie kursorem zamiast przytrzymania). */
const IS_WEB = Platform.OS === "web";

/** Bazowe rozmiary czcionek wykresu (px). */
const CHART_FONT_SIZE = {
  axis: 9,
  date: 10,
  slotDate: 8,
  state: 12,
} as const;

/**
 * Wynik portfela ze wskazanego dnia wykresu.
 *
 * Kwota pozostaje w walucie portfela, a procent jest liczony względem kosztu aktywów.
 */
export interface PortfolioSnapshotSelection {
  /** Numer dnia snapshotu. */
  snapshotDate: number;
  /** Zysk/strata z tego dnia w walucie portfela. */
  profit: number;
  /** Zysk/strata z tego dnia jako procent kosztu aktywów. */
  profitPercent: number;
}

/**
 * Właściwości {@link PortfolioValueBarChart}.
 * @inline
 */
interface PortfolioValueBarChartProps {
  /** Portfel, którego historia jest wyświetlana. */
  portfolio: Portfolio;
  /** Data wskazanego słupka albo `null`, gdy pokazywany jest bieżący wynik. */
  selectedDate: number | null;
  /**
   * Wywoływane po wskazaniu słupka (najechanie na webie, przytrzymanie na
   * urządzeniu dotykowym); `null` po zjechaniu kursorem lub zwolnieniu palca.
   */
  onSelectPoint: (selection: PortfolioSnapshotSelection | null) => void;
  /** Mnożnik rozmiaru tekstów wspólny z kartą portfela. */
  textScale?: number;
}

interface PortfolioSnapshotLoadResult {
  portfolio: Portfolio;
  snapshots: PortfolioSnapshot[];
  failed: boolean;
}

/** Punkt wykresu z wartością w walucie wyświetlanej i wynikiem procentowym. */
interface DisplayedSnapshotPoint {
  /** Numer dnia snapshotu. */
  snapshotDate: number;
  /** Zysk/strata w walucie portfela. */
  value: number;
  /** Zysk/strata przeliczony na walutę wyświetlaną. */
  displayedValue: number;
  /** Zysk/strata jako procent kosztu aktywów. */
  profitPercent: number;
}

/**
 * Pokazuje łączny zysk/stratę portfela w kolejnych snapshotach.
 *
 * Wskazanie słupka przekazuje jego wynik do karty portfela przez
 * `onSelectPoint`. Na webie wystarczy najechanie kursorem, a na urządzeniach
 * dotykowych trzeba słupek przytrzymać i można przesuwać palcem po kolejnych
 * słupkach. Każdy nowy słupek pod palcem daje delikatną wibrację.
 *
 * @param props Właściwości komponentu.
 */
export function PortfolioValueBarChart({
  portfolio,
  selectedDate,
  onSelectPoint,
  textScale = 1,
}: PortfolioValueBarChartProps) {
  const { colors } = useTheme();
  const display = useDisplayCurrency();
  const [snapshotLoadResult, setSnapshotLoadResult] =
    useState<PortfolioSnapshotLoadResult | null>(null);
  const plotWidthRef = useRef(0);
  const selectAtXRef = useRef<(x: number, width: number) => void>(() => {});
  const clearSelectionRef = useRef<() => void>(() => {});
  const currentLoadResult =
    snapshotLoadResult?.portfolio === portfolio ? snapshotLoadResult : null;
  const snapshots = currentLoadResult?.snapshots ?? EMPTY_SNAPSHOTS;
  const loading = currentLoadResult === null;
  const loadFailed = currentLoadResult?.failed ?? false;

  useEffect(() => {
    let active = true;

    const loadSnapshots = async () => {
      try {
        const result =
          MOCK_SNAPSHOT_COUNT === null
            ? await getPortfolioSnapshots(portfolio.walletId)
            : createRandomPortfolioSnapshots(
                portfolio.walletId,
                MOCK_SNAPSHOT_COUNT,
              );

        if (active) {
          setSnapshotLoadResult({
            portfolio,
            snapshots: result,
            failed: false,
          });
        }
      } catch (error: unknown) {
        console.error(
          "Nie udało się wczytać historii wartości portfela:",
          error,
        );
        if (active) {
          setSnapshotLoadResult({ portfolio, snapshots: [], failed: true });
        }
      }
    };

    void loadSnapshots();

    return () => {
      active = false;
    };
  }, [portfolio]);

  // Zakres wykresu skaluje się automatycznie do liczby dostępnych snapshotów.
  const range = getSnapshotRangeForCount(snapshots.length);
  const points = useMemo(
    () => getPortfolioSnapshotPoints(snapshots, range),
    [snapshots, range],
  );
  // Wartości są przeliczane na walutę wyświetlaną, bez zmiany danych źródłowych.
  const displayedPoints = useMemo<DisplayedSnapshotPoint[]>(() => {
    const snapshotsByDate = new Map(
      snapshots.map((snapshot) => [snapshot.snapshot_date, snapshot]),
    );

    return points.map((point) => {
      const snapshot = snapshotsByDate.get(point.snapshotDate);
      const costValue = (snapshot?.assets_value ?? 0) - point.value;

      return {
        snapshotDate: point.snapshotDate,
        value: point.value,
        displayedValue: display.convertForDisplay(
          point.value,
          portfolio.currency,
        ),
        profitPercent: costValue > 0 ? (point.value / costValue) * 100 : 0,
      };
    });
  }, [display, points, portfolio.currency, snapshots]);

  const lastIndex = displayedPoints.length - 1;
  const hasFewerThanSevenPoints = displayedPoints.length < 7;
  const barSlotCount = Math.max(7, displayedPoints.length);
  const firstSlotDate = hasFewerThanSevenPoints
    ? (displayedPoints[lastIndex]?.snapshotDate ?? 0) - barSlotCount + 1
    : (displayedPoints[0]?.snapshotDate ?? 0);
  const hasSelectedPoint =
    selectedDate !== null &&
    displayedPoints.some((point) => point.snapshotDate === selectedDate);
  const values = displayedPoints.map((point) => point.displayedValue);
  const minValue = values.length ? Math.min(0, ...values) : 0;
  const maxValue = values.length ? Math.max(0, ...values) : 0;
  const valueSpan = maxValue - minValue;
  const zeroRatio = valueSpan === 0 ? 1 : maxValue / valueSpan;
  const currencySymbol = display.displaySymbol(portfolio.currency);
  const fontSize = (size: number) => ({ fontSize: size * textScale });

  // Gdy wybrany dzień zniknie z zakresu (np. po przesunięciu okna historii),
  // wracamy do bieżącego wyniku zamiast zostawiać nieaktualny wybór.
  useEffect(() => {
    if (
      selectedDate !== null &&
      displayedPoints.length > 0 &&
      !hasSelectedPoint
    ) {
      onSelectPoint(null);
    }
  }, [displayedPoints.length, hasSelectedPoint, onSelectPoint, selectedDate]);

  const selectPoint = (point: DisplayedSnapshotPoint) => {
    hapticSelection();
    onSelectPoint({
      snapshotDate: point.snapshotDate,
      profit: point.value,
      profitPercent: point.profitPercent,
    });
  };

  /**
   * Wybiera słupek znajdujący się pod poziomą pozycją `x` w obszarze wykresu
   * o szerokości `width`. Wspólne dla najechania kursorem i gestu na mobile.
   */
  const selectPointAtX = (x: number, width: number) => {
    if (width <= 0) return;

    const clampedX = Math.min(Math.max(x, 0), width - 1);
    const slotWidth = (width - BARS_GAP * (barSlotCount - 1)) / barSlotCount;
    if (slotWidth <= 0) return;

    const index = Math.min(
      barSlotCount - 1,
      Math.max(0, Math.floor(clampedX / (slotWidth + BARS_GAP))),
    );
    const slotDate = firstSlotDate + index;
    const point = hasFewerThanSevenPoints
      ? displayedPoints.find((item) => item.snapshotDate === slotDate)
      : displayedPoints[index];

    if (!point) {
      if (selectedDate !== null) onSelectPoint(null);
      return;
    }
    if (selectedDate === point.snapshotDate) return;

    selectPoint(point);
  };
  useEffect(() => {
    selectAtXRef.current = selectPointAtX;
    clearSelectionRef.current = () => onSelectPoint(null);
  });

  // eslint-disable-next-line react-hooks/refs
  const [longPressGesture] = useState(() =>
    Gesture.LongPress()
      .minDuration(BAR_LONG_PRESS_DELAY_MS)
      .maxDistance(999999)
      .runOnJS(true)
      .onStart((event) => {
        selectAtXRef.current(event.x, plotWidthRef.current);
      })
      .onTouchesMove((event) => {
        const touch = event.allTouches[0];
        if (touch) {
          selectAtXRef.current(touch.x, plotWidthRef.current);
        }
      })
      .onFinalize(() => {
        clearSelectionRef.current();
      }),
  );

  const handlePlotPointerMove = (event: PointerEvent) => {
    if (!IS_WEB) return;

    const bounds = (
      event.currentTarget as unknown as HTMLElement
    ).getBoundingClientRect();
    const { clientX } = event.nativeEvent as unknown as { clientX: number };
    selectPointAtX(clientX - bounds.left, bounds.width);
  };

  const handlePlotPointerLeave = () => {
    if (IS_WEB) onSelectPoint(null);
  };

  if (loading) {
    return (
      <View style={styles.stateContainer}>
        <Text
          style={[
            styles.stateText,
            fontSize(CHART_FONT_SIZE.state),
            { color: colors.textMuted },
          ]}
        >
          Ładowanie historii...
        </Text>
      </View>
    );
  }

  if (loadFailed || displayedPoints.length === 0) {
    return (
      <View style={styles.stateContainer}>
        <Text
          style={[
            styles.stateText,
            fontSize(CHART_FONT_SIZE.state),
            { color: colors.textMuted },
          ]}
        >
          {loadFailed
            ? "Nie udało się wczytać historii wartości."
            : "Historia wartości pojawi się po zapisaniu pierwszego snapshotu."}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.chart}>
        <View style={styles.axisLabels}>
          <Text
            style={[
              styles.axisLabel,
              fontSize(CHART_FONT_SIZE.axis),
              { color: colors.textMuted },
            ]}
          >
            {formatCompactMoney(maxValue, currencySymbol)}
          </Text>
          <Text
            style={[
              styles.axisLabel,
              fontSize(CHART_FONT_SIZE.axis),
              { color: colors.textMuted },
            ]}
          >
            {formatCompactMoney(minValue, currencySymbol)}
          </Text>
        </View>

        <View
          style={styles.plot}
          onLayout={(event) => {
            plotWidthRef.current = event.nativeEvent.layout.width;
          }}
        >
          <View
            style={[
              styles.gridLine,
              styles.gridLineTop,
              { backgroundColor: colors.textMuted, opacity: 0.2 },
            ]}
          />
          <View
            style={[
              styles.gridLine,
              styles.gridLineMiddle,
              { backgroundColor: colors.textMuted, opacity: 0.14 },
            ]}
          />
          <View
            style={[
              styles.gridLine,
              styles.gridLineBottom,
              { backgroundColor: colors.textMuted, opacity: 0.2 },
            ]}
          />
          <View
            style={[
              styles.zeroLine,
              {
                top: `${zeroRatio * 100}%`,
                backgroundColor: colors.textMuted,
                opacity: 0.35,
              },
            ]}
          />

          <View style={styles.bars}>
            {Array.from({ length: barSlotCount }, (_, index) => {
              const slotDate = firstSlotDate + index;
              const point = hasFewerThanSevenPoints
                ? displayedPoints.find((item) => item.snapshotDate === slotDate)
                : displayedPoints[index];
              if (!point) {
                return (
                  <View key={`empty-slot-${slotDate}`} style={styles.barSlot} />
                );
              }

              const isProfit = point.displayedValue >= 0;
              const barHeight =
                valueSpan === 0 || point.displayedValue === 0
                  ? 0
                  : Math.max(
                      2,
                      (Math.abs(point.displayedValue) / valueSpan) * 100,
                    );
              const selected = point.snapshotDate === selectedDate;
              const dimmed = hasSelectedPoint && !selected;

              return (
                <View
                  key={point.snapshotDate}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={`${formatSnapshotDate(point.snapshotDate)}, ${formatSignedMoney(
                    point.displayedValue,
                    currencySymbol,
                  )}`}
                  accessibilityHint={
                    IS_WEB
                      ? "Najedź kursorem, aby zobaczyć wynik portfela z tego dnia"
                      : "Przytrzymaj i przeciągnij po wykresie, aby porównać dni"
                  }
                  accessibilityState={{ selected }}
                  style={styles.barSlot}
                >
                  <View
                    style={[
                      styles.bar,
                      {
                        height: barHeight,
                        top: isProfit ? undefined : `${zeroRatio * 100}%`,
                        bottom: isProfit
                          ? `${(1 - zeroRatio) * 100}%`
                          : undefined,
                        borderTopLeftRadius: isProfit ? 4 : undefined,
                        borderTopRightRadius: isProfit ? 4 : undefined,
                        borderBottomLeftRadius: isProfit ? undefined : 4,
                        borderBottomRightRadius: isProfit ? undefined : 4,
                        backgroundColor: dimmed
                          ? colors.textMuted
                          : isProfit
                            ? colors.positive
                            : colors.negative,
                        opacity: dimmed ? 0.45 : 1,
                      },
                    ]}
                  />
                </View>
              );
            })}
          </View>

          {IS_WEB ? (
            <View
              style={StyleSheet.absoluteFill}
              onPointerMove={handlePlotPointerMove}
              onPointerLeave={handlePlotPointerLeave}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          ) : (
            <GestureDetector gesture={longPressGesture}>
              <View
                style={StyleSheet.absoluteFill}
                collapsable={false}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            </GestureDetector>
          )}
        </View>
      </View>

      <View style={styles.dateLabels}>
        {hasFewerThanSevenPoints ? (
          Array.from({ length: barSlotCount }, (_, index) => {
            const slotDate = firstSlotDate + index;
            return (
              <Text
                key={slotDate}
                style={[
                  styles.slotDateLabel,
                  fontSize(CHART_FONT_SIZE.slotDate),
                  { color: colors.textMuted },
                ]}
                numberOfLines={1}
              >
                {formatSnapshotDate(slotDate)}
              </Text>
            );
          })
        ) : (
          <>
            <Text
              style={[
                fontSize(CHART_FONT_SIZE.date),
                { color: colors.textMuted },
              ]}
            >
              {formatSnapshotDate(displayedPoints[0].snapshotDate)}
            </Text>
            <Text
              style={[
                fontSize(CHART_FONT_SIZE.date),
                { color: colors.textMuted },
              ]}
            >
              {formatSnapshotDate(displayedPoints[lastIndex].snapshotDate)}
            </Text>
          </>
        )}
      </View>
    </View>
  );
}

/**
 * Formatuje kwotę w postaci skróconej, np. `12,3 tys. zł`.
 *
 * @param value Kwota w walucie wyświetlanej.
 * @param currencySymbol Symbol waluty wyświetlanej.
 * @returns Skrócona kwota z symbolem waluty.
 */
function formatCompactMoney(value: number, currencySymbol: string): string {
  const absoluteValue = Math.abs(value);
  const divisor =
    absoluteValue >= 1_000_000 ? 1_000_000 : absoluteValue >= 1_000 ? 1_000 : 1;
  const suffix =
    divisor === 1_000_000 ? " mln" : divisor === 1_000 ? " tys." : "";
  const formatted = (value / divisor).toLocaleString("pl-PL", {
    maximumFractionDigits: divisor === 1 ? 0 : 1,
  });

  return `${formatted}${suffix} ${currencySymbol}`.trim();
}

/**
 * Formatuje kwotę ze znakiem `+`/`−`, np. `+1 234,56 zł`.
 *
 * @param value Kwota w walucie wyświetlanej.
 * @param currencySymbol Symbol waluty wyświetlanej.
 * @returns Kwota ze znakiem i symbolem waluty.
 */
function formatSignedMoney(value: number, currencySymbol: string): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const formatted = Math.abs(value).toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return `${sign}${formatted} ${currencySymbol}`.trim();
}

/**
 * Formatuje numer dnia snapshotu jako krótką datę (np. `12 gru`).
 *
 * @param snapshotDate Numer dnia od 1970-01-01 liczony w UTC.
 * @returns Data w polskim formacie, bez roku.
 */
export function formatSnapshotDate(snapshotDate: number): string {
  return new Date(snapshotDate * DAY_MS).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    marginTop: 8,
    padding: 8,
  },
  chart: {
    flexDirection: "row",
    height: 140,
    marginTop: 0,
  },
  axisLabels: {
    justifyContent: "space-between",
    paddingBottom: 8,
    paddingRight: 8,
    paddingTop: 0,
    width: 40,
  },
  axisLabel: {
    fontVariant: ["tabular-nums"],
  },
  plot: {
    flex: 1,
    height: 140,
    justifyContent: "flex-end",
    position: "relative",
  },
  gridLine: {
    height: StyleSheet.hairlineWidth,
    left: 0,
    position: "absolute",
    right: 0,
  },
  gridLineTop: {
    top: 0,
  },
  gridLineMiddle: {
    top: "50%",
  },
  gridLineBottom: {
    bottom: 0,
  },
  zeroLine: {
    height: StyleSheet.hairlineWidth,
    left: 0,
    position: "absolute",
    right: 0,
  },
  bars: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: BARS_GAP,
    height: "100%",
    justifyContent: "space-between",
  },
  barSlot: {
    alignItems: "center",
    flex: 1,
    height: "100%",
    justifyContent: "flex-end",
    position: "relative",
  },
  bar: {
    left: "14%",
    minWidth: 3,
    position: "absolute",
    width: "72%",
  },
  dateLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginLeft: 40,
    marginBottom: 2,
    gap: 3,
  },
  slotDateLabel: {
    flex: 1,
    textAlign: "center",
  },
  stateContainer: {
    backgroundColor: "rgba(128, 128, 128, 0.1)",
    borderRadius: 12,
    marginTop: 5,
    padding: 8,
  },
  stateText: {
    textAlign: "center",
  },
});
