import { StyleSheet, View } from "react-native";
import { usePortfolios } from "../portfolio/PortfolioProvider";
import { BalancePortfolioCard } from "./BalancePortfolioCard";

export function PortfolioOverviewCard() {
  const { activePortfolio } = usePortfolios();

  if (!activePortfolio) return null;

  return (
    <View style={styles.wrapper}>
      <BalancePortfolioCard portfolio={activePortfolio} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 12 },
});
