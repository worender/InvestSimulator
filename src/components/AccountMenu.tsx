/**
 * Rozwijane menu konta (pod awatarem w nagłówku panelu).
 *
 * @module src/components/AccountMenu
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme";
import { HeaderMenu, HeaderMenuRow } from "./HeaderMenu";
import { AccountAvatar } from "./settings/AccountAvatar";

/**
 * Właściwości {@link AccountMenu}.
 * @inline
 */
type AccountMenuProps = {
  /** Wywoływane po zakończeniu animacji zamykania — rodzic powinien wtedy odmontować menu. */
  onClose: () => void;
};

/**
 * Menu konta wysuwane pod nagłówkiem panelu.
 *
 * Zawiera: aktywne konto, przejście do „Dane konta i hasło”, listę kont do
 * przełączenia (aktywne oznaczone), „Dodaj konto” (otwiera ustawienia z listą
 * kont) i „Wyloguj”. Każda akcja zamyka menu z animacją, a dotknięcie tła
 * zamyka je bez akcji.
 *
 * @param props Właściwości komponentu.
 */
export function AccountMenu({ onClose }: AccountMenuProps) {
  const { colors, accounts, activeAccount, switchAccount, logout } =
    useTheme();
  const router = useRouter();

  const openSettings = (
    params: { section?: string; openAccounts?: string },
    close: () => void,
  ) => {
    router.navigate({ pathname: "/settings", params });
    close();
  };

  return (
    <HeaderMenu onClose={onClose} closeLabel="Zamknij menu konta">
      {(close) => (
        <>
          <View style={styles.profile}>
            <AccountAvatar
              uri={activeAccount?.avatar_uri}
              name={activeAccount?.username ?? "Inwestor"}
              size={64}
              accentBorder
            />
            <Text
              numberOfLines={1}
              style={[styles.profileName, { color: colors.text }]}
            >
              {activeAccount?.username ?? "Inwestor"}
            </Text>
          </View>

          <HeaderMenuRow
            icon="person-outline"
            label="Dane konta i hasło"
            onPress={() => openSettings({ section: "account" }, close)}
          />

          <View style={styles.sectionLabelWrap}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
              KONTA
            </Text>
          </View>

          {accounts.map((account) => {
            const isActive = account.id === activeAccount?.id;
            return (
              <Pressable
                key={account.id}
                onPress={() => {
                  if (!isActive) void switchAccount(account.id);
                  close();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                style={({ pressed }) => [
                  styles.accountRow,
                  {
                    borderBottomColor: colors.borderGlass,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    opacity: pressed ? 0.65 : 1,
                  },
                ]}
              >
                <AccountAvatar
                  uri={account.avatar_uri}
                  name={account.username}
                  size={30}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.accountName,
                    { color: isActive ? colors.text : colors.textMuted },
                  ]}
                >
                  {account.username}
                </Text>
                {isActive ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={colors.accent}
                  />
                ) : null}
              </Pressable>
            );
          })}

          <HeaderMenuRow
            icon="add-circle-outline"
            label="Dodaj konto"
            onPress={() => openSettings({ openAccounts: "1" }, close)}
          />

          <HeaderMenuRow
            icon="log-out-outline"
            label="Wyloguj"
            tone="negative"
            last
            onPress={() => {
              void logout();
              close();
            }}
          />
        </>
      )}
    </HeaderMenu>
  );
}

const styles = StyleSheet.create({
  profile: {
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  profileName: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginTop: 6,
    textAlign: "center",
  },
  profileMeta: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  portfolioList: {
    alignItems: "center",
    gap: 1,
    marginTop: 2,
  },
  portfolioName: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  sectionLabelWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  accountName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: "700",
  },
});
