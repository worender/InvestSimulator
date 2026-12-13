/**
 * Rozwijana lista kont w ustawieniach.
 *
 * @module src/components/settings/AccountSwitcher
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Reanimated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { UserProfile } from "../../database/database";
import { hapticSelection } from "../../haptics";
import { useTheme } from "../../theme";
import { AccountAvatar } from "./AccountAvatar";

/**
 * Właściwości {@link AccountSwitcher}.
 * @inline
 */
type AccountSwitcherProps = {
  /** Wszystkie konta. */
  accounts: UserProfile[];
  /** Id aktywnego konta; brak lub nieznane — pierwsze konto. */
  activeAccountId?: number;
  /** Czy lista jest rozwinięta (komponent kontrolowany). */
  expanded: boolean;
  /** Wywoływane po naciśnięciu nagłówka z aktywnym kontem. */
  onToggle: () => void;
  /** Wywoływane po wybraniu konta z listy. */
  onSelect: (account: UserProfile) => void;
  /** Wywoływane po naciśnięciu „Dodaj konto”. */
  onAdd: () => void;
};

/**
 * Nagłówek z aktywnym kontem, który rozwija (z animacją wysokości i obrotem
 * strzałki) listę wszystkich kont oraz przycisk dodania konta.
 *
 * @param props Właściwości komponentu.
 */
export function AccountSwitcher({
  accounts,
  activeAccountId,
  expanded,
  onToggle,
  onSelect,
  onAdd,
}: AccountSwitcherProps) {
  const { colors } = useTheme();
  const [contentHeight, setContentHeight] = useState(0);
  const height = useSharedValue(0);
  const rotation = useSharedValue(expanded ? 1 : 0);
  const activeAccount =
    accounts.find((account) => account.id === activeAccountId) ?? accounts[0];

  useEffect(() => {
    height.value = withTiming(expanded ? contentHeight : 0, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
    });
  }, [contentHeight, expanded, height]);

  useEffect(() => {
    rotation.value = withTiming(expanded ? 1 : 0, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  }, [expanded, rotation]);

  const bodyAnimatedStyle = useAnimatedStyle(() => ({
    height: height.value,
  }));

  const chevronAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value * 180}deg` }],
  }));

  const handleContentLayout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    setContentHeight((current) =>
      Math.abs(current - nextHeight) < 0.5 ? current : nextHeight,
    );
  };

  if (!activeAccount) return null;

  return (
    <View style={styles.area}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Konto ${activeAccount.username}. Rozwiń listę kont`}
        style={({ pressed }) => [
          styles.accountBox,
          {
            borderBottomColor: colors.borderGlass,
            opacity: pressed ? 0.68 : 1,
          },
        ]}
      >
        <AccountAvatar
          uri={activeAccount.avatar_uri}
          name={activeAccount.username}
          size={48}
          accentBorder={expanded}
        />

        <View style={styles.accountCopy}>
          <Text
            numberOfLines={1}
            style={[styles.accountName, { color: colors.text }]}
          >
            {activeAccount.username}
          </Text>
        </View>

        <Reanimated.View style={chevronAnimatedStyle}>
          <Ionicons name="chevron-down" size={19} color={colors.textMuted} />
        </Reanimated.View>
      </Pressable>

      <Reanimated.View
        style={[styles.dropdownClip, bodyAnimatedStyle]}
        pointerEvents={expanded ? "auto" : "none"}
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
      >
        <View onLayout={handleContentLayout} style={styles.dropdownBody}>
          <View
            style={[styles.dropdown, { backgroundColor: colors.background }]}
          >
            {accounts.map((account, index) => {
              const isActive = account.id === activeAccount.id;
              return (
                <Pressable
                  key={account.id}
                  onPress={() => {
                    hapticSelection();
                    onSelect(account);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  style={({ pressed }) => [
                    styles.accountRow,
                    {
                      borderBottomColor: colors.borderGlass,
                      borderBottomWidth:
                        index < accounts.length - 1
                          ? StyleSheet.hairlineWidth
                          : 0,
                      opacity: pressed ? 0.68 : 1,
                    },
                  ]}
                >
                  <AccountAvatar
                    uri={account.avatar_uri}
                    name={account.username}
                    size={34}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.rowName,
                      { color: isActive ? colors.text : colors.textMuted },
                    ]}
                  >
                    {account.username}
                  </Text>
                  {isActive ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={19}
                      color={colors.accent}
                    />
                  ) : null}
                </Pressable>
              );
            })}

            <Pressable
              onPress={onAdd}
              accessibilityRole="button"
              accessibilityLabel="Dodaj nowe konto"
              style={({ pressed }) => [
                styles.addRow,
                {
                  borderTopColor: colors.borderGlass,
                  opacity: pressed ? 0.68 : 1,
                },
              ]}
            >
              <View style={styles.addBadge}>
                <Ionicons name="add" size={19} color={colors.positive} />
              </View>
              <Text style={[styles.addText, { color: colors.text }]}>
                Dodaj nowe konto
              </Text>
            </Pressable>
          </View>
        </View>
      </Reanimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    width: "100%",
    alignSelf: "center",
    marginTop: 8,
  },
  accountBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  accountCopy: { flex: 1, minWidth: 0 },
  accountName: {
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.25,
  },
  dropdownClip: {
    overflow: "hidden",
  },
  dropdownBody: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  dropdown: {
    overflow: "hidden",
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
  },
  rowName: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
  },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  addBadge: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  addText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
