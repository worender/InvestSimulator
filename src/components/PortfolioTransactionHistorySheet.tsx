import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { getTransactions, type Transaction } from "../database/database";
import { useDisplayCurrency } from "../displayCurrency";
import { useTheme } from "../theme";
import { SettingsSheet } from "./settings/SettingsSheet";

interface PortfolioTransactionHistorySheetProps {
  walletId: number;
  portfolioName: string;
  portfolioCurrency: string;
  onClose: () => void;
}

function formatNumber(value: number, decimals = 2): string {
  return Math.abs(value).toLocaleString("pl-PL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PortfolioTransactionHistorySheet({
  walletId,
  portfolioName,
  portfolioCurrency,
  onClose,
}: PortfolioTransactionHistorySheetProps) {
  const { colors } = useTheme();
  const display = useDisplayCurrency();
  const [historyState, setHistoryState] = useState<
    | { walletId: number; status: "loading" }
    | {
        walletId: number;
        status: "success";
        transactions: Transaction[];
      }
    | { walletId: number; status: "error"; error: string }
  >(() => ({ walletId, status: "loading" }));
  const currentHistoryState =
    historyState.walletId === walletId
      ? historyState
      : { walletId, status: "loading" as const };
  const loading = currentHistoryState.status === "loading";
  const error =
    currentHistoryState.status === "error"
      ? currentHistoryState.error
      : null;
  const transactions =
    currentHistoryState.status === "success"
      ? currentHistoryState.transactions
      : [];

  useEffect(() => {
    let active = true;

    getTransactions(walletId)
      .then((result) => {
        if (active) {
          setHistoryState({ walletId, status: "success", transactions: result });
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setHistoryState({
            walletId,
            status: "error",
            error:
              reason instanceof Error
                ? reason.message
                : "Nie udało się wczytać historii transakcji.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [walletId]);

  const formatMoney = (amount: number, sourceCurrency: string) => {
    const converted = display.convertForDisplay(amount, sourceCurrency);
    return `${formatNumber(converted)} ${display.displaySymbol(sourceCurrency)}`;
  };

  

  return (
    <SettingsSheet
      title="Historia transakcji"
      subtitle={portfolioName}
      height="90%"
      onClose={onClose}
    >
      {loading ? (
        <View style={styles.state}>
          <ActivityIndicator color={colors.accent} />
          <Text style={[styles.stateText, { color: colors.textMuted }]}>
            Wczytywanie historii…
          </Text>
        </View>
      ) : error ? (
        <View style={styles.state}>
          <Ionicons
            name="alert-circle-outline"
            size={28}
            color={colors.negative}
          />
          <Text style={[styles.stateText, { color: colors.negative }]}>
            {error}
          </Text>
        </View>
      ) : transactions.length === 0 ? (
        <View style={styles.state}>
          <Ionicons
            name="receipt-outline"
            size={28}
            color={colors.textMuted}
          />
          <Text style={[styles.stateText, { color: colors.textMuted }]}>
            Brak zarejestrowanych transakcji w tym portfelu.
          </Text>
        </View>
      ) : (
        <View>
          {transactions.map((transaction, index) => {
            const isBuy = transaction.type === "BUY";
            const actionColor = isBuy ? colors.positive : colors.negative;
            const instrumentCurrency =
              transaction.currency ?? portfolioCurrency;
            const quantityDecimals = transaction.quantity < 1 ? 3 : 2;
            console.log(`Transaction history: ${transaction.tax}`);

            return (
              <View
                key={transaction.id}
                style={[
                  styles.transactionRow,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.borderGlass,
                  },
                ]}
              >
                <View style={styles.headingRow}>
                  <View style={styles.identity}>
                    <View style={styles.titleRow}>
                      <Text
                        style={[styles.symbol, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {transaction.symbol}
                        {transaction.exchange ? (
                          <Text
                            style={[
                              styles.exchange,
                              { color: colors.textMuted },
                            ]}
                          >
                            {" "}
                            · {transaction.exchange}
                          </Text>
                        ) : null}
                      </Text>
                      <Text
                        style={[
                          styles.type,
                          { color: actionColor, backgroundColor: isBuy ? colors.positiveGlass : colors.negativeGlass },
                        ]}
                      >
                        {isBuy ? "Kupno" : "Sprzedaż"}
                      </Text>
                    </View>
                    {transaction.name ? (
                      <Text
                        style={[styles.name, { color: colors.textMuted }]}
                        numberOfLines={1}
                      >
                        {transaction.name}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={[styles.total, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {transaction.total_wallet === null
                      ? "—"
                      : formatMoney(transaction.total_wallet, portfolioCurrency)}
                  </Text>
                </View>

                <Text style={[styles.details, { color: colors.textMuted }]}>
                  {formatNumber(transaction.quantity, quantityDecimals)} szt. ×{" "}
                  {formatMoney(transaction.price, instrumentCurrency)}
                </Text>
                <Text style={[styles.details, { color: colors.textMuted }]}>
                  {formatDate(transaction.created_at)}
                  
                </Text>
                {transaction.fee !== null && transaction.fee > 0 ? (
                  <Text style={[styles.details, { color: colors.textMuted }]}>
                    Opłata: {formatMoney(transaction.fee, portfolioCurrency)}
                  </Text>
                ) : null}
                {transaction.tax > 0 ? (
                  <Text style={[styles.details, { color: colors.textMuted }]}>
                    Podatek: {formatMoney(transaction.tax, portfolioCurrency)}
                  </Text>
                ) : null}
                {transaction.financing_cost > 0 ? (
                  <Text style={[styles.details, { color: colors.textMuted }]}>
                    Koszt finansowania:{" "}
                    {formatMoney(
                      transaction.financing_cost,
                      portfolioCurrency,
                    )}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </SettingsSheet>
  );
}

const styles = StyleSheet.create({
  state: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 180,
    gap: 12,
    paddingHorizontal: 24,
  },
  stateText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  transactionRow: {
    paddingVertical: 14,
    gap: 6,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  identity: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  symbol: {
    fontSize: 15,
    fontWeight: "700",
  },
  exchange: {
    fontSize: 11,
    fontWeight: "400",
  },
  type: {
    overflow: "hidden",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: "700",
  },
  name: {
    fontSize: 12,
    fontWeight: "500",
  },
  total: {
    maxWidth: "48%",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "right",
  },
  details: {
    fontSize: 12,
    lineHeight: 17,
  },
});
