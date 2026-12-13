/**
 * Sekcja zleceń oczekujących na ekranie portfela.
 *
 * @module src/components/PendingOrdersSection
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useDisplayCurrency } from "../displayCurrency";
import type { PendingOrderItem } from "../portfolio/types";
import { useTheme } from "../theme";
import { Section } from "./Section";

/** Właściwości {@link PendingOrdersSection}. */
interface PendingOrdersSectionProps {
  /** Zlecenia oczekujące aktywnego portfela. */
  orders: PendingOrderItem[];
  /** Waluta portfela (kwoty zarezerwowane). */
  portfolioCurrency: string;
  /** Zlecenie w trakcie anulowania — pokazuje wskaźnik ładowania. */
  cancellingOrderId: number | null;
  /** Anuluje zlecenie. */
  onCancelOrder: (order: PendingOrderItem) => void;
}

/** Liczba bez znaku w formacie pl-PL z ustaloną liczbą miejsc po przecinku. */
function formatNumber(value: number, decimals = 2): string {
  return Math.abs(value).toLocaleString("pl-PL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Data realizacji zlecenia w formacie DD.MM.RRRR. */
function formatOrderDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Sekcja wyświetlająca oczekujące zlecenia aktywnego portfela nad filarami.
 *
 * @param props Właściwości sekcji.
 */
export function PendingOrdersSection({
  orders,
  portfolioCurrency,
  cancellingOrderId,
  onCancelOrder,
}: PendingOrdersSectionProps) {
  const { colors } = useTheme();
  const display = useDisplayCurrency();

  if (orders.length === 0) return null;

  const formatMoney = (value: number, sourceCurrency: string) => {
    const converted = display.convertForDisplay(value, sourceCurrency);
    const symbol = display.displaySymbol(sourceCurrency);
    return `${formatNumber(converted)} ${symbol}`;
  };

  return (
    <Section label="Oczekujące zlecenia">
      <View>
        {orders.map((order, index) => {
          const isBuy = order.type === "BUY";
          const isCancelling = cancellingOrderId === order.id;
          const isBusy = cancellingOrderId !== null;
          const badgeBg = isBuy ? colors.positiveGlass : colors.negativeGlass;
          const badgeText = isBuy ? colors.positive : colors.negative;
          const quantityDecimals = order.quantity < 1 ? 3 : 2;
          const amountLabel = isBuy
            ? `Pobrano: ${formatMoney(order.reservedAmount, portfolioCurrency)}`
            : `Szac. wpływ: ${formatMoney(order.quantity * order.referencePrice, order.currency)}`;

          return (
            <View
              key={order.id}
              style={[
                styles.orderRow,
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.borderGlass,
                },
              ]}
            >
              <View style={styles.topRow}>
                <View style={styles.orderIdentity}>
                  <View style={styles.orderTitleRow}>
                    <Text style={[styles.orderSymbol, { color: colors.text }]}>
                      {order.symbol}
                    </Text>
                    <View
                      style={[styles.typeBadge, { backgroundColor: badgeBg }]}
                    >
                      <Text
                        style={[styles.typeBadgeText, { color: badgeText }]}
                      >
                        {isBuy ? "Kupno" : "Sprzedaż"}
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={[styles.orderName, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {order.positionId
                      ? `${order.name} · pozycja #${order.positionId}`
                      : order.name}
                  </Text>
                </View>

                <Pressable
                  onPress={() => onCancelOrder(order)}
                  disabled={isBusy}
                  accessibilityRole="button"
                  accessibilityLabel={`Usuń oczekujące zlecenie ${order.symbol}`}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.cancelButton,
                    {
                      opacity:
                        isBusy && !isCancelling ? 0.45 : pressed ? 0.6 : 1,
                    },
                  ]}
                >
                  {isCancelling ? (
                    <ActivityIndicator size="small" color={colors.negative} />
                  ) : (
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={colors.negative}
                    />
                  )}
                </Pressable>
              </View>

              <View style={styles.bottomRow}>
                <View style={styles.metaGroup}>
                  <Text
                    style={[styles.metaText, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {amountLabel}
                  </Text>
                  <Text
                    style={[styles.metaText, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    Realizacja: {formatOrderDate(order.scheduledAt)}
                  </Text>
                </View>

                <Text
                  style={[styles.quantityPrice, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {formatNumber(order.quantity, quantityDecimals)} @{" "}
                  {formatMoney(order.referencePrice, order.currency)}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  orderRow: {
    paddingVertical: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  orderIdentity: {
    flex: 1,
    gap: 2,
  },
  orderTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  orderSymbol: {
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  typeBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  orderName: {
    fontSize: 12,
    fontWeight: "500",
  },
  cancelButton: {
    padding: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  metaGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 2,
  },
  metaText: {
    fontSize: 12,
    fontWeight: "600",
  },
  quantityPrice: {
    fontSize: 14,
    fontWeight: "700",
    textAlign: "right",
  },
});
