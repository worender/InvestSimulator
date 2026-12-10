import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  getPortfolioSnapshots,
  type PortfolioSnapshot,
} from "../database/database";
import { useDisplayCurrency } from "../displayCurrency";
import type { Portfolio } from "../portfolio/types";
import {
  createRandomPortfolioSnapshots,
  getPortfolioSnapshotPoints,
  getSnapshotRangeForCount,
} from "../portfolio/portfolioSnapshotChart";
import { useTheme } from "../theme";

// Stała określająca jeden dzień w milisekundach.
const DAY_MS = 86_400_000;
/**
 * Tymczasowy przełącznik podglądu: liczba generuje wskazaną liczbę mockowych
 * snapshotów, a `null` przywraca dane pobierane z bazy.
 */
const MOCK_SNAPSHOT_COUNT: number | null = null;

const EMPTY_SNAPSHOTS: PortfolioSnapshot[] = [];

/** Właściwości wykresu historii zysku portfela. */
interface PortfolioValueBarChartProps {
  portfolio: Portfolio;
}

interface PortfolioSnapshotLoadResult {
  portfolio: Portfolio;
  snapshots: PortfolioSnapshot[];
  failed: boolean;
}

/**
 * Pokazuje łączny zysk/stratę portfela w kolejnych snapshotach.
 */
export function PortfolioValueBarChart({
  portfolio,
}: PortfolioValueBarChartProps) {
  const { colors } = useTheme();
  const display = useDisplayCurrency();
  const [snapshotLoadResult, setSnapshotLoadResult] =
    useState<PortfolioSnapshotLoadResult | null>(null);
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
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
          setSnapshotLoadResult({ portfolio, snapshots: result, failed: false });
        }
      } catch (error: unknown) {
        console.error("Nie udało się wczytać historii wartości portfela:", error);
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
  const displayedPoints = useMemo(
    () =>
      points.map((point) => ({
        ...point,
        displayedValue: display.convertForDisplay(
          point.value,
          portfolio.currency,
        ),
      })),
    [display, points, portfolio.currency],
  );

  const lastIndex = displayedPoints.length - 1;
  const hasFewerThanSevenPoints = displayedPoints.length < 7;
  const barSlotCount = Math.max(7, displayedPoints.length);
  const firstSlotDate = hasFewerThanSevenPoints
    ? (displayedPoints[lastIndex]?.snapshotDate ?? 0) - barSlotCount + 1
    : (displayedPoints[0]?.snapshotDate ?? 0);
  const activeIndex =
    selectedDate === null
      ? lastIndex
      : displayedPoints.findIndex((point) => point.snapshotDate === selectedDate);
  const selectedPoint =
    activeIndex >= 0 ? displayedPoints[activeIndex] : displayedPoints[lastIndex];
  const values = displayedPoints.map((point) => point.displayedValue);
  const minValue = values.length ? Math.min(0, ...values) : 0;
  const maxValue = values.length ? Math.max(0, ...values) : 0;
  const valueSpan = maxValue - minValue;
  const zeroRatio = valueSpan === 0 ? 1 : maxValue / valueSpan;
  const firstValue = displayedPoints[0]?.displayedValue ?? 0;
  const lastValue = displayedPoints[lastIndex]?.displayedValue ?? 0;
  // To różnica wartości na początku i końcu zakresu, bez korekty o wpłaty i wypłaty.
  const change = lastValue - firstValue;
  const changeColor = change >= 0 ? colors.positive : colors.negative;
  const currencySymbol = display.displaySymbol(portfolio.currency);

  if (loading) {
    return (
      <View style={styles.stateContainer}>
        <Text style={[styles.stateText, { color: colors.textMuted }]}>
          Ładowanie historii...
        </Text>
      </View>
    );
  }

  if (loadFailed || displayedPoints.length === 0) {
    return (
      <View style={styles.stateContainer}>
        <Text style={[styles.stateText, { color: colors.textMuted }]}>
          {loadFailed
            ? "Nie udało się wczytać historii wartości."
            : "Historia wartości pojawi się po zapisaniu pierwszego snapshotu."}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* {displayedPoints.length > 1 && (
        <Text style={[styles.change, { color: changeColor }]}>
          {formatSignedMoney(change, currencySymbol)}
        </Text>
      )} */}

      <View style={styles.chart}>
        <View style={styles.axisLabels}>
          <Text style={[styles.axisLabel, { color: colors.textMuted }]}>
            {formatCompactMoney(maxValue, currencySymbol)}
          </Text>
          <Text style={[styles.axisLabel, { color: colors.textMuted }]}>
            {formatCompactMoney(minValue, currencySymbol)}
          </Text>
        </View>

        <View style={styles.plot}>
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
                ? displayedPoints.find(
                    (item) => item.snapshotDate === slotDate,
                  )
                : displayedPoints[index];
              if (!point) {
                return (
                  <View
                    key={`empty-slot-${slotDate}`}
                    style={styles.barSlot}
                  />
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
              const selected = point.snapshotDate === selectedPoint?.snapshotDate;

              return (
                <Pressable
                  key={point.snapshotDate}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatSnapshotDate(point.snapshotDate)}, ${display.formatMoneyForDisplay(
                    point.value,
                    portfolio.currency,
                  )}`}
                  accessibilityState={{ selected }}
                  onPress={() => setSelectedDate(point.snapshotDate)}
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
                        backgroundColor: isProfit
                          ? colors.positive
                          : colors.negative,
                        opacity: selected ? 1 : 0.55,
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.dateLabels}>
        {hasFewerThanSevenPoints
          ? Array.from({ length: barSlotCount }, (_, index) => {
              const slotDate = firstSlotDate + index;
              return (
                <Text
                  key={slotDate}
                  style={[styles.slotDateLabel, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {formatSnapshotDate(slotDate)}
                </Text>
              );
            })
          : (
            <>
              <Text style={[styles.dateLabel, { color: colors.textMuted }]}>
                {formatSnapshotDate(displayedPoints[0].snapshotDate)}
              </Text>
              <Text style={[styles.dateLabel, { color: colors.textMuted }]}>
                {formatSnapshotDate(displayedPoints[lastIndex].snapshotDate)}
              </Text>
            </>
          )}
      </View>

      {selectedPoint && (
        <View
          style={[
            styles.selectedPoint,
            {
              backgroundColor: colors.surfaceGlass,
              borderColor: changeColor,
              borderWidth: 1,
            },
          ]}
        >
          <Text style={[styles.selectedDate, { color: colors.textMuted }]}>
            {formatSnapshotDate(selectedPoint.snapshotDate, true)}
          </Text>
          <Text style={[styles.selectedValue, { color: colors.text }]}>
            {formatSignedMoney(selectedPoint.displayedValue, currencySymbol)}
          </Text>
        </View>
      )}

      {displayedPoints.length === 1 && (
        <Text style={[styles.firstSnapshotHint, { color: colors.textMuted }]}>
          Kolejne dni pojawią się na wykresie wraz z nowymi snapshotami.
        </Text>
      )}
    </View>
  );
}

function formatCompactMoney(value: number, currencySymbol: string): string {
  const absoluteValue = Math.abs(value);
  const divisor = absoluteValue >= 1_000_000 ? 1_000_000 : absoluteValue >= 1_000 ? 1_000 : 1;
  const suffix =
    divisor === 1_000_000 ? " mln" : divisor === 1_000 ? " tys." : "";
  const formatted = (value / divisor).toLocaleString("pl-PL", {
    maximumFractionDigits: divisor === 1 ? 0 : 1,
  });

  return `${formatted}${suffix} ${currencySymbol}`.trim();
}

function formatSignedMoney(value: number, currencySymbol: string): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const formatted = Math.abs(value).toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return `${sign}${formatted} ${currencySymbol}`.trim();
}

function formatSnapshotDate(snapshotDate: number, includeYear = false): string {
  return new Date(snapshotDate * DAY_MS).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

const styles = StyleSheet.create({
  container: {
    
    borderRadius: 12,
    marginTop: 8,
    padding: 8,
  },
  change: {
    alignSelf: "flex-end",
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginBottom: 4,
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
    fontSize: 9,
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
    gap: 3,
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
  dateLabel: {
    fontSize: 10,
  },
  slotDateLabel: {
    flex: 1,
    fontSize: 8,
    textAlign: "center",
  },
  selectedPoint: {
    alignItems: "center",
    borderRadius: 9,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
  
  },
  selectedDate: {
    fontSize: 11,
  },
  selectedValue: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  stateContainer: {
    backgroundColor: "rgba(128, 128, 128, 0.1)",
    borderRadius: 12,
    marginTop: 5,
    padding: 8,
  },
  stateText: {
    fontSize: 12,
    textAlign: "center",
  },
  firstSnapshotHint: {
    fontSize: 11,
    marginTop: 8,
    textAlign: "center",
  },
});
