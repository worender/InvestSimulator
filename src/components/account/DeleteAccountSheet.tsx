/**
 * Arkusz potwierdzenia usunięcia konta.
 *
 * @module src/components/account/DeleteAccountSheet
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { UserProfile } from "../../database/database";
import {
  checkPassword,
  hasPassword,
  PASSWORD_UNREADABLE_MESSAGE,
} from "../../database/passwords";
import { useTheme } from "../../theme";
import { AccountAvatar } from "../settings/AccountAvatar";
import { PasswordField } from "../settings/PasswordField";
import { SettingsSheet } from "../settings/SettingsSheet";
import { PANEL_MAX_WIDTH } from "./CreateAccountPanel";

/** Właściwości {@link DeleteAccountSheet}. */
export type DeleteAccountSheetProps = {
  /** Konto, które ma zostać usunięte. */
  account: UserProfile;
  /** Ostatniego konta nie da się usunąć — arkusz tylko to wyjaśnia. */
  isLastAccount: boolean;
  /** Zamyka arkusz bez usuwania konta. */
  onClose: () => void;
  /** Wywoływane po udanym usunięciu (arkusz zamyka się sam). */
  onDeleted: (username: string) => void;
};

/**
 * Potwierdzenie usunięcia konta.
 *
 * - przy otwarciu sprawdza, czy konto ma hasło ({@link hasPassword});
 * - konto chronione hasłem wymaga jego podania — hasło jest weryfikowane
 *   ({@link checkPassword}) przed wywołaniem `deleteAccount` z kontekstu motywu;
 * - ostatniego konta nie da się usunąć — arkusz pokazuje tylko wyjaśnienie;
 * - usunięcie aktywnego konta przełącza aplikację na inne konto (a jeśli
 *   ono ma hasło, wymaga ponownego zalogowania).
 *
 * @param props - Zobacz {@link DeleteAccountSheetProps}.
 */
export function DeleteAccountSheet({
  account,
  isLastAccount,
  onClose,
  onDeleted,
}: DeleteAccountSheetProps) {
  const { colors, deleteAccount } = useTheme();
  const [checking, setChecking] = useState(true);
  const [protectedAccount, setProtectedAccount] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    hasPassword(account.id)
      .then((value) => {
        if (active) setProtectedAccount(value);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [account.id]);

  const confirm = async () => {
    if (deleting || isLastAccount) return;
    setError(null);

    if (protectedAccount && !password) {
      setError("Podaj hasło, aby potwierdzić usunięcie konta.");
      return;
    }

    setDeleting(true);
    try {
      if (protectedAccount) {
        const result = await checkPassword(account.id, password);
        if (result !== "ok") {
          setError(
            result === "unreadable"
              ? PASSWORD_UNREADABLE_MESSAGE
              : "Nieprawidłowe hasło. Spróbuj ponownie.",
          );
          return;
        }
      }
      await deleteAccount(account.id);
      onDeleted(account.username);
      onClose();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Nie udało się usunąć konta. Spróbuj ponownie.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const disabled = deleting || checking || isLastAccount;

  return (
    <SettingsSheet
      title="Usuń konto"
      subtitle="Operacja nieodwracalna"
      height="72%"
      onClose={onClose}
    >
      <View style={styles.root}>
        <View style={styles.accountBlock}>
          <AccountAvatar
            uri={account.avatar_uri}
            name={account.username}
            size={64}
          />
          <Text style={[styles.accountName, { color: colors.text }]}>
            {account.username}
          </Text>
        </View>

        <View
          style={[
            styles.warningBox,
            {
              backgroundColor: colors.negativeGlass,
              borderColor: colors.borderGlass,
            },
          ]}
        >
          <Ionicons
            name={
              isLastAccount ? "information-circle-outline" : "warning-outline"
            }
            size={20}
            color={colors.negative}
          />
          <Text style={[styles.warningText, { color: colors.text }]}>
            {isLastAccount
              ? "To jedyne konto w aplikacji, więc nie można go usunąć. Najpierw utwórz inne konto."
              : "Zostaną trwale usunięte portfele, pozycje, historia transakcji, ulubione instrumenty, zapisane artykuły i ustawienia tego konta. Tej operacji nie można cofnąć."}
          </Text>
        </View>

        {checking ? (
          <ActivityIndicator color={colors.accent} style={styles.loader} />
        ) : null}

        {!checking && protectedAccount && !isLastAccount ? (
          <PasswordField
            label="HASŁO DO KONTA"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setError(null);
            }}
            placeholder="Wpisz hasło, aby potwierdzić"
            onSubmitEditing={confirm}
          />
        ) : null}

        {error ? (
          <Text
            style={[styles.error, { color: colors.negative }]}
            accessibilityLiveRegion="polite"
          >
            {error}
          </Text>
        ) : null}

        <Pressable
          onPress={confirm}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityState={{ disabled, busy: deleting }}
          style={({ pressed }) => [
            styles.deleteButton,
            {
              backgroundColor: colors.negative,
              opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
            },
          ]}
        >
          {deleting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Ionicons name="trash-outline" size={19} color="#ffffff" />
              <Text style={styles.deleteText}>Usuń konto na zawsze</Text>
            </>
          )}
        </Pressable>

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.cancelButton,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={[styles.cancelText, { color: colors.textMuted }]}>
            Anuluj
          </Text>
        </Pressable>
      </View>
    </SettingsSheet>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%", maxWidth: PANEL_MAX_WIDTH, alignSelf: "center" },
  accountBlock: { alignItems: "center", marginBottom: 18 },
  accountName: { fontSize: 17, fontWeight: "800", marginTop: 10 },
  warningBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 18,
  },
  warningText: { flex: 1, fontSize: 12, lineHeight: 18 },
  loader: { marginBottom: 18 },
  error: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 12,
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
  },
  deleteText: { color: "#ffffff", fontSize: 14, fontWeight: "800" },
  cancelButton: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  cancelText: { fontSize: 14, fontWeight: "700" },
});
