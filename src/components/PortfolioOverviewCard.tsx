/**
 * Karta podsumowania wybranego portfela na pulpicie.
 *
 * @module src/components/PortfolioOverviewCard
 */
import { StyleSheet, View } from "react-native";
import { usePortfolios } from "../portfolio/PortfolioProvider";
import { BalancePortfolioCard } from "./BalancePortfolioCard";

/** Karta salda wybranego portfela; nic nie renderuje, gdy brak portfela. */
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
