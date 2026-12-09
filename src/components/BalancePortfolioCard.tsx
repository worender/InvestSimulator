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
  const portfolioValue = portfolio.cashBalance + portfolio.assetsValue;

  const formatMoney = (value: number) =>
    formatMoneyForDisplay(value, portfolio.currency);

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
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  Wolne środki + wartość inwestycji
                </Text>
              </View>
              <Ionicons
                name="wallet-outline"
                size={24}
                color={colors.accent}
              />
            </View>

            <Text
              style={[styles.total, { color: colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatMoney(portfolioValue)}
            </Text>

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
    fontSize: 14,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  total: {
    fontSize: 30,
    fontWeight: "700",
    marginTop: 10,
  },
  breakdown: {
    gap: 8,
    marginTop: 14,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  breakdownLabel: {
    fontSize: 12,
  },
  breakdownValue: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "right",
  },
});