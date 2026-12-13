/**
 * Popup z akcjami dla aktywnego portfolio.
 *
 * @module src/components/PortfolioMenu
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme";
import { HeaderMenu, HeaderMenuRow } from "./HeaderMenu";

/**
 * Właściwości {@link PortfolioMenu}.
 * @inline
 */
type PortfolioMenuProps = {
  /** Nazwa aktualnie wybranego portfolio wyświetlana nad akcjami. */
  portfolioName: string;
  /** Czy osiągnięto limit tworzenia portfolio. */
  canAddPortfolio: boolean;
  /** Czy można usunąć portfolio bez naruszenia wymogu posiadania jednego. */
  canDeletePortfolio: boolean;
  /** Wywoływane po zamknięciu popupu. */
  onClose: () => void;
  /** Otwiera formularz wpłaty, wypłaty lub transferu. */
  onCashOperation: () => void;
  /** Otwiera formularz dodawania portfolio. */
  onAddPortfolio: () => void;
  /** Otwiera formularz edycji nazwy portfolio. */
  onEditPortfolio: () => void;
  /** Rozpoczyna usuwanie aktualnego portfolio. */
  onDeletePortfolio: () => void;
};

/**
 * Menu akcji dla aktualnie wybranego portfolio.
 *
 * @param props Właściwości menu.
 */
export function PortfolioMenu({
  portfolioName,
  canAddPortfolio,
  canDeletePortfolio,
  onClose,
  onCashOperation,
  onAddPortfolio,
  onEditPortfolio,
  onDeletePortfolio,
}: PortfolioMenuProps) {
  const { colors } = useTheme();

  return (
    <HeaderMenu onClose={onClose} closeLabel="Zamknij menu portfolio">
      {(close) => (
        <>
          <View style={styles.heading}>
            <Ionicons name="wallet-outline" size={26} color={colors.accent} />
            <Text
              numberOfLines={1}
              style={[styles.portfolioName, { color: colors.text }]}
            >
              {portfolioName}
            </Text>
          </View>

          <HeaderMenuRow
            icon="swap-horizontal-outline"
            label="Operacje"
            onPress={() => {
              onCashOperation();
              close();
            }}
          />
          <HeaderMenuRow
            icon="add-circle-outline"
            label="Dodaj"
            dimmed={!canAddPortfolio}
            onPress={() => {
              onAddPortfolio();
              close();
            }}
          />
          <HeaderMenuRow
            icon="create-outline"
            label="Edytuj"
            onPress={() => {
              onEditPortfolio();
              close();
            }}
          />
          {canDeletePortfolio && (
            <HeaderMenuRow
              icon="trash-outline"
              label="Usuń"
              tone="negative"
              last
              onPress={() => {
                onDeletePortfolio();
                close();
              }}
            />
          )}
        </>
      )}
    </HeaderMenu>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  portfolioName: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
    textAlign: "center",
  },
});
