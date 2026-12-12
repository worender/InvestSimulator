/**
 * Karta podsumowania portfela: łączna wartość, podział środków, wynik i wykres.
 *
 * Gdy któraś z głównych kwot nie mieści się w karcie, cała typografia karty jest
 * proporcjonalnie zmniejszana. Wskazanie słupka wykresu (najechanie kursorem na
 * webie albo przytrzymanie i przeciągnięcie po słupkach na urządzeniu dotykowym)
 * podmienia bieżący wynik na wynik z tego dnia; zjechanie kursorem lub
 * zwolnienie palca wraca do bieżącego wyniku.
 *
 * @module src/components/BalancePortfolioCard
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useDisplayCurrency } from "../displayCurrency";
import type { Portfolio } from "../portfolio/types";
import { useTheme } from "../theme";
import { GlassBackground } from "./GlassBackground";
import {
  formatSnapshotDate,
  PortfolioValueBarChart,
  type PortfolioSnapshotSelection,
} from "./PortfolioValueBarChart";

/** Najmniejszy dopuszczalny mnożnik czcionek karty. */
const MIN_TEXT_SCALE = 0.7;
/** Odstęp między kolumnami podziału środków w pikselach (zgodny ze stylem `breakdown`). */
const BREAKDOWN_GAP = 16;
/** Szerokość ukrytej warstwy pomiarowej (px); mieści najdłuższą kwotę w jednej linii. */
const MEASURE_LAYER_WIDTH = 4000;

/** Bazowe rozmiary czcionek karty (px); mnożone przez `textScale`. */
const CARD_FONT_SIZE = {
  name: 17,
  label: 12,
  total: 30,
  breakdown: 20,
  profit: 18,
  percent: 11,
} as const;

/**
 * Właściwości {@link BalancePortfolioCard}.
 * @inline
 */
interface BalancePortfolioCardProps {
  /** Portfel do zaprezentowania. */
  portfolio: Portfolio;
}

/** Naturalne szerokości głównych kwot zmierzone w ukrytej warstwie. */
type MeasuredWidths = {
  /** Szerokość tekstu łącznej wartości portfela. */
  total: number;
  /** Szerokość tekstu wolnych środków. */
  cash: number;
  /** Szerokość tekstu wartości inwestycji. */
  assets: number;
};

const INITIAL_MEASURED_WIDTHS: MeasuredWidths = {
  total: 0,
  cash: 0,
  assets: 0,
};

/** Wybór słupka wykresu wraz z portfelem, do którego należy. */
interface SnapshotSelection {
  /** Identyfikator portfela — chroni przed pokazaniem wyboru po zmianie portfela. */
  portfolioId: string;
  /** Wynik portfela z wybranego dnia. */
  point: PortfolioSnapshotSelection;
}

/**
 * Karta portfela z łączną wartością, podziałem środków, wynikiem i historią.
 *
 * @param props Właściwości komponentu.
 */
export function BalancePortfolioCard({ portfolio }: BalancePortfolioCardProps) {
  const { colors } = useTheme();
  const { formatMoneyForDisplay } = useDisplayCurrency();
  const [contentWidth, setContentWidth] = useState(0);
  const [measuredWidths, setMeasuredWidths] = useState(INITIAL_MEASURED_WIDTHS);
  const [selection, setSelection] = useState<SnapshotSelection | null>(null);

  const formatMoney = (value: number) =>
    formatMoneyForDisplay(value, portfolio.currency);
  const totalValueText = formatMoney(
    portfolio.cashBalance + portfolio.assetsValue,
  );
  const cashValueText = formatMoney(portfolio.cashBalance);
  const assetsValueText = formatMoney(portfolio.assetsValue);

  // Skala jest liczona tak, aby najszersza z głównych kwot zmieściła się
  // w swojej kolumnie. Dzięki temu zmniejszają się wszystkie teksty karty,
  // a nie tylko ten, który jest za długi.
  const textScale = useMemo(() => {
    if (contentWidth <= 0) return 1;

    const breakdownWidth = (contentWidth - BREAKDOWN_GAP) / 2;
    const ratios: number[] = [];

    if (measuredWidths.total > 0) {
      ratios.push(contentWidth / measuredWidths.total);
    }
    if (breakdownWidth > 0) {
      if (measuredWidths.cash > 0) {
        ratios.push(breakdownWidth / measuredWidths.cash);
      }
      if (measuredWidths.assets > 0) {
        ratios.push(breakdownWidth / measuredWidths.assets);
      }
    }

    if (ratios.length === 0) return 1;
    return Math.min(1, Math.max(MIN_TEXT_SCALE, Math.min(...ratios)));
  }, [contentWidth, measuredWidths]);

  const fontSize = (size: number) => ({ fontSize: size * textScale });

  const handleContentLayout = (event: LayoutChangeEvent) => {
    setContentWidth(Math.ceil(event.nativeEvent.layout.width));
  };

  const measure = (key: keyof MeasuredWidths) => (event: LayoutChangeEvent) => {
    const width = Math.ceil(event.nativeEvent.layout.width);
    setMeasuredWidths((current) =>
      current[key] === width ? current : { ...current, [key]: width },
    );
  };

  const handleSelectPoint = (point: PortfolioSnapshotSelection | null) => {
    setSelection(point ? { portfolioId: portfolio.id, point } : null);
  };

  const selectedPoint =
    selection?.portfolioId === portfolio.id ? selection.point : null;
  const profitValue = selectedPoint?.profit ?? portfolio.profitCurrency;
  const profitPercent = selectedPoint?.profitPercent ?? portfolio.profitPercent;
  const isProfit = profitValue > 0;
  const isLoss = profitValue < 0;
  const profitColor = isProfit
    ? colors.positive
    : isLoss
      ? colors.negative
      : colors.textMuted;
  const profitPercentBackground = isProfit
    ? colors.positiveGlass
    : isLoss
      ? colors.negativeGlass
      : colors.surfaceMuted;

  const formatSignedMoney = (value: number) => {
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    return `${sign}${formatMoney(Math.abs(value))}`;
  };
  const formatSignedPercent = (value: number) => {
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    const formatted = Math.abs(value).toLocaleString("pl-PL", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${sign}${formatted}%`;
  };

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.card,
          Platform.OS === "android" && { backgroundColor: colors.surface },
        ]}
      >
        <View style={styles.cardClip}>
          <GlassBackground intensity={45} tintColor={colors.accent + "15"} />

          <View style={styles.content} onLayout={handleContentLayout}>
            <View
              style={styles.measureLayer}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text
                style={[styles.measureText, { fontSize: CARD_FONT_SIZE.total }]}
                numberOfLines={1}
                onLayout={measure("total")}
              >
                {totalValueText}
              </Text>
              <Text
                style={[
                  styles.measureText,
                  { fontSize: CARD_FONT_SIZE.breakdown },
                ]}
                numberOfLines={1}
                onLayout={measure("cash")}
              >
                {cashValueText}
              </Text>
              <Text
                style={[
                  styles.measureText,
                  { fontSize: CARD_FONT_SIZE.breakdown },
                ]}
                numberOfLines={1}
                onLayout={measure("assets")}
              >
                {assetsValueText}
              </Text>
            </View>

            <View style={styles.header}>
              <View style={styles.titleContainer}>
                <Text
                  style={[
                    styles.name,
                    fontSize(CARD_FONT_SIZE.name),
                    { color: colors.text },
                  ]}
                  numberOfLines={1}
                >
                  {portfolio.name}
                </Text>
              </View>
              <Ionicons name="wallet-outline" size={24} color={colors.accent} />
            </View>

            <View style={styles.totalSection}>
              <Text
                style={[
                  fontSize(CARD_FONT_SIZE.label),
                  { color: colors.textMuted },
                ]}
              >
                Łączna wartość portfela
              </Text>
              <Text
                style={[
                  styles.totalValue,
                  fontSize(CARD_FONT_SIZE.total),
                  { color: colors.text },
                ]}
                numberOfLines={1}
              >
                {totalValueText}
              </Text>
            </View>

            <View style={styles.breakdown}>
              <View style={styles.breakdownColumn}>
                <Text
                  style={[
                    styles.breakdownLabel,
                    fontSize(CARD_FONT_SIZE.label),
                    { color: colors.textMuted },
                  ]}
                >
                  Wolne środki
                </Text>
                <Text
                  style={[
                    styles.breakdownValue,
                    fontSize(CARD_FONT_SIZE.breakdown),
                    { color: colors.text },
                  ]}
                  numberOfLines={1}
                >
                  {cashValueText}
                </Text>
              </View>
              <View style={styles.breakdownColumn}>
                <Text
                  style={[
                    styles.breakdownLabel,
                    fontSize(CARD_FONT_SIZE.label),
                    { color: colors.textMuted },
                  ]}
                >
                  Wartość inwestycji
                </Text>
                <Text
                  style={[
                    styles.breakdownValue,
                    fontSize(CARD_FONT_SIZE.breakdown),
                    { color: colors.text },
                  ]}
                  numberOfLines={1}
                >
                  {assetsValueText}
                </Text>
              </View>
            </View>

            <View style={styles.profitSection}>
              <Text
                style={[
                  fontSize(CARD_FONT_SIZE.label),
                  { color: colors.textMuted },
                ]}
                numberOfLines={1}
              >
                {selectedPoint
                  ? `Zysk · ${formatSnapshotDate(selectedPoint.snapshotDate)}`
                  : "Zysk"}
              </Text>

              <View style={styles.profitRow}>
                <Text
                  style={[
                    styles.profitValue,
                    fontSize(CARD_FONT_SIZE.profit),
                    { color: profitColor },
                  ]}
                  numberOfLines={1}
                >
                  {formatSignedMoney(profitValue)}
                </Text>
                <View
                  style={[
                    styles.profitPercentBadge,
                    { backgroundColor: profitPercentBackground },
                  ]}
                >
                  <Text
                    style={[
                      styles.profitPercent,
                      fontSize(CARD_FONT_SIZE.percent),
                      { color: profitColor },
                    ]}
                  >
                    {formatSignedPercent(profitPercent)}
                  </Text>
                </View>
              </View>
            </View>

            <PortfolioValueBarChart
              portfolio={portfolio}
              selectedDate={selectedPoint?.snapshotDate ?? null}
              onSelectPoint={handleSelectPoint}
              textScale={textScale}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "relative",
    marginTop: 16,
    marginBottom: 4,
  },
  card: {
    borderRadius: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  cardClip: {
    borderRadius: 18,
    overflow: "hidden",
    padding: 15,
  },
  content: {
    zIndex: 1,
  },
  measureLayer: {
    alignItems: "flex-start",
    left: 0,
    opacity: 0,
    position: "absolute",
    top: 0,
    width: MEASURE_LAYER_WIDTH,
    zIndex: -1,
  },
  measureText: {
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  titleContainer: {
    flex: 1,
  },
  name: {
    fontWeight: "700",
  },
  totalSection: {
    marginTop: 12,
  },
  totalValue: {
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  breakdown: {
    flexDirection: "row",
    gap: BREAKDOWN_GAP,
    marginTop: 8,
  },
  breakdownColumn: {
    flex: 1,
    minWidth: 0,
  },
  breakdownLabel: {
    marginBottom: 4,
  },
  breakdownValue: {
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  profitSection: {
    marginTop: 10,
  },
  profitRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    marginTop: 2,
  },
  profitValue: {
    flexShrink: 1,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  profitPercentBadge: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  profitPercent: {
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
