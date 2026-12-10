import Ionicons from "@expo/vector-icons/Ionicons";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useDisplayCurrency } from "../displayCurrency";
import type { Portfolio } from "../portfolio/types";
import { useTheme } from "../theme";
import { GlassBackground } from "./GlassBackground";
import { PortfolioValueBarChart } from "./PortfolioValueBarChart";

interface BalancePoerfolioCardProps {
  portfolio: Portfolio;
}

export function BalancePortfolioCard({
  portfolio,
}: BalancePoerfolioCardProps) {
  const { colors } = useTheme();
  const { formatMoneyForDisplay } = useDisplayCurrency();

  const formatMoney = (value: number) =>
    formatMoneyForDisplay(value, portfolio.currency);
  const profitColor =
    portfolio.profitCurrency > 0
      ? colors.positive
      : portfolio.profitCurrency < 0
        ? colors.negative
        : colors.textMuted;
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

          <View style={styles.content}>
            <View style={styles.header}>
              <View style={styles.titleContainer}>
                <Text
                  style={[styles.name, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {portfolio.name}
                </Text>
              </View>
              <Ionicons
                name="wallet-outline"
                size={24}
                color={colors.accent}
              />
            </View>

            <View style={styles.totalSection}>
              <Text style={[styles.totalLabel, { color: colors.textMuted }]}>
                Łączna wartość portfela
              </Text>
              <Text
                style={[styles.totalValue, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {formatMoney(portfolio.cashBalance + portfolio.assetsValue)}
              </Text>
            </View>

            <View style={styles.breakdown}>
              <View style={styles.breakdownColumn}>
                <Text style={[styles.breakdownLabel, { color: colors.textMuted }]}>
                  Wolne środki
                </Text>
                <Text
                  style={[styles.breakdownValue, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {formatMoney(portfolio.cashBalance)}
                </Text>
              </View>
              <View style={styles.breakdownColumn}>
                <Text style={[styles.breakdownLabel, { color: colors.textMuted }]}>
                  Wartość inwestycji
                </Text>
                <Text
                  style={[styles.breakdownValue, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {formatMoney(portfolio.assetsValue)}
                </Text>
              </View>
            </View>

            <View style={styles.profitSection}>
              <Text style={[styles.breakdownLabel, { color: colors.textMuted }]}>
                Łączny zysk na dziś
              </Text>
              <View style={styles.profitRow}>
                <Text
                  style={[styles.profitValue, { color: profitColor }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {formatSignedMoney(portfolio.profitCurrency)}
                </Text>
                <Text style={[styles.profitPercent, { color: profitColor }]}>
                  {formatSignedPercent(portfolio.profitPercent)}
                </Text>
              </View>
            </View>

            <PortfolioValueBarChart portfolio={portfolio} />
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
    fontSize: 17,
    fontWeight: "700",
  },
  totalSection: {
    marginTop: 12,
  },
  totalLabel: {
    fontSize: 12,
  },
  totalValue: {
    fontSize: 30,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  breakdown: {
    flexDirection: "row",
    gap: 16,
    marginTop: 8,
  },
  breakdownColumn: {
    flex: 1,
    minWidth: 0,
  },
  breakdownLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  breakdownValue: {
    fontSize: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  profitSection: {
    marginTop: 10,

  },
  profitRow: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: 8,
    justifyContent: "flex-start",
    marginTop: 2,
  },
  profitValue: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  profitPercent: {
    flexShrink: 0,
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});