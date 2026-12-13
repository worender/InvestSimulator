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
import { hapticWarning } from "../../haptics";
import { useTheme } from "../../theme";
import { AccountAvatar } from "../settings/AccountAvatar";
import { PasswordField } from "../settings/PasswordField";
import { SettingsSheet } from "../settings/SettingsSheet";
import { useWebDialog } from "../web/WebDialog";
import {
  useWebSecondaryButtonColors,
  webDialogStyles,
} from "../web/webDialogStyles";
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
  const { colors, mode, deleteAccount } = useTheme();
  const isDark = mode === "dark";
  const isWeb = useWebDialog();
  const webSecondary = useWebSecondaryButtonColors();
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
      hapticWarning();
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
      height="auto"
      onClose={onClose}
    >
      <View style={styles.root}>
        <View style={styles.accountBlock}>
          <AccountAvatar
            uri={account.avatar_uri}
            name={account.username}
            size={64}
          />
          <Text
            numberOfLines={1}
            style={[styles.accountName, { color: colors.text }]}
          >
            {account.username}
          </Text>
        </View>

        <View
          style={[
            styles.warningBox,
            {
              backgroundColor: isLastAccount
                ? colors.accentGlass
                : colors.negativeGlass,
              borderColor: isLastAccount
                ? colors.borderGlass
                : `${colors.negative}44`,
            },
            isWeb && webDialogStyles.box,
          ]}
        >
          <Ionicons
            name={
              isLastAccount ? "information-circle-outline" : "warning-outline"
            }
            size={20}
            color={isLastAccount ? colors.accent : colors.negative}
            style={styles.warningIcon}
          />
          <Text
            style={[
              styles.warningText,
              { color: colors.text },
              isWeb && webDialogStyles.text,
            ]}
          >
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

        <View
          style={[
            styles.actions,
            isWeb && [
              webDialogStyles.actions,
              webDialogStyles.actionsPrimaryLast,
            ],
          ]}
        >
          {!isLastAccount ? (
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
                isWeb && webDialogStyles.button,
              ]}
            >
              {deleting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <Ionicons
                    name="trash-outline"
                    size={isWeb ? 16 : 19}
                    color="#ffffff"
                  />
                  <Text
                    style={[
                      styles.deleteText,
                      isWeb && webDialogStyles.buttonText,
                    ]}
                  >
                    Usuń konto na zawsze
                  </Text>
                </>
              )}
            </Pressable>
          ) : null}

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.cancelButton,
              {
                backgroundColor: isDark
                  ? "rgba(255, 255, 255, 0.06)"
                  : "rgba(0, 0, 0, 0.05)",
                opacity: pressed ? 0.7 : 1,
              },
              isWeb && [webDialogStyles.button, webSecondary],
            ]}
          >
            <Text
              style={[
                styles.cancelText,
                { color: colors.text },
                isWeb && webDialogStyles.buttonText,
              ]}
            >
              {isLastAccount ? "Zamknij" : "Anuluj"}
            </Text>
          </Pressable>
        </View>
      </View>
    </SettingsSheet>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%", maxWidth: PANEL_MAX_WIDTH, alignSelf: "center" },
  accountBlock: { alignItems: "center", marginBottom: 18 },
  accountName: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.25,
    marginTop: 10,
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 18,
  },
  warningIcon: { marginTop: 1 },
  warningText: { flex: 1, fontSize: 13, lineHeight: 19 },
  loader: { marginBottom: 18 },
  error: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 12,
  },
  actions: { gap: 10 },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
  },
  deleteText: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  cancelButton: {
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { fontSize: 14, fontWeight: "700" },
});
