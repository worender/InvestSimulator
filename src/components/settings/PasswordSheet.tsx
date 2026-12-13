/**
 * Arkusz ustawiania lub zmiany hasła konta.
 *
 * @module src/components/settings/PasswordSheet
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
import {
  PASSWORD_MIN_LENGTH,
  validateNewPassword,
} from "../../database/checkSecurityParam";
import {
  checkPassword,
  clearPassword,
  hasPassword,
  PASSWORD_UNREADABLE_MESSAGE,
  setPassword,
  type PasswordCheckResult,
} from "../../database/passwords";
import { hapticLight, hapticWarning } from "../../haptics";
import { NOTIFICATION_GROUPS, notify } from "../../notificationBus";
import { useTheme } from "../../theme";
import { useWebDialog } from "../web/webDialogBase";
import { webDialogStyles } from "../web/webDialogStyles";
import { PasswordField } from "./PasswordField";
import { SettingsSheet } from "./SettingsSheet";

/**
 * Właściwości {@link PasswordSheet}.
 * @inline
 */
type PasswordSheetProps = {
  /** Konto, którego hasło jest zmieniane. */
  userId: number;
  /** Wywoływane przy zamknięciu, także po udanym zapisie. */
  onClose: () => void;
  /** Wywoływane po zapisaniu hasła. */
  onSaved?: () => void;
  onRemoved?: () => void;
};

/**
 * Arkusz ustawiania hasła (gdy konto go nie ma) albo zmiany hasła (wymaga
 * podania obecnego).
 *
 * Nowe hasło sprawdza wspólna {@link validateNewPassword} — te same zasady
 * (długość `PASSWORD_MIN_LENGTH`–`PASSWORD_MAX_LENGTH`, zgodność z potwierdzeniem)
 * co przy zakładaniu konta.
 * Hasło jest zapisywane przez `setPassword` (sól + SHA-256). Każdy wynik
 * (błąd walidacji, złe obecne hasło, sukces) jest zgłaszany powiadomieniem.
 *
 * @param props Właściwości komponentu.
 */
export function PasswordSheet({
  userId,
  onClose,
  onSaved,
  onRemoved,
}: PasswordSheetProps) {
  const { colors, biometricEnabled, setBiometricEnabled } = useTheme();
  const isWeb = useWebDialog();
  const [checking, setChecking] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    hasPassword(userId)
      .then((value) => {
        if (!active) return;
        setConfigured(value);
        setChecking(false);
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  /** Komunikat, gdy obecne hasło jest błędne albo nie da się go odczytać. */
  const notifyWrongPassword = (result: PasswordCheckResult) => {
    notify({
      variant: "error",
      title:
        result === "unreadable"
          ? "Nie udało się sprawdzić hasła"
          : "Nieprawidłowe hasło",
      category: NOTIFICATION_GROUPS.account,
      message:
        result === "unreadable"
          ? PASSWORD_UNREADABLE_MESSAGE
          : "Obecne hasło nie jest poprawne. Spróbuj ponownie.",
    });
  };

  const save = async () => {
    // Te same zasady co w panelu zakładania konta (wcześniej arkusz miał
    // własne sprawdzenie bez limitu długości).
    try {
      validateNewPassword(newPassword, confirmation);
    } catch (error) {
      notify({
        variant: "warning",
        title: "Nieprawidłowe hasło",
        category: NOTIFICATION_GROUPS.account,
        message:
          error instanceof Error ? error.message : "Sprawdź wpisane hasło.",
      });
      return;
    }

    hapticLight();
    setSaving(true);
    try {
      if (configured) {
        const result = await checkPassword(userId, currentPassword);
        if (result !== "ok") {
          notifyWrongPassword(result);
          return;
        }
      }

      await setPassword(userId, newPassword);
      notify({
        variant: "success",
        title: configured ? "Hasło zmienione" : "Hasło ustawione",
        category: NOTIFICATION_GROUPS.account,
        message: "Od teraz możesz logować się hasłem do swojego konta.",
      });
      onSaved?.();
      onClose();
    } catch {
      notify({
        variant: "error",
        title: "Nie udało się zapisać hasła",
        category: NOTIFICATION_GROUPS.account,
        message: "Spróbuj ponownie za chwilę.",
      });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    hapticWarning();
    setSaving(true);
    try {
      const result = await checkPassword(userId, currentPassword);
      if (result !== "ok") {
        notifyWrongPassword(result);
        return;
      }

      const hadBiometrics = biometricEnabled;
      await clearPassword(userId);
      if (hadBiometrics) {
        await setBiometricEnabled(false);
      }

      notify({
        variant: "success",
        title: "Hasło usunięte",
        category: NOTIFICATION_GROUPS.account,
        message: hadBiometrics
          ? "Usunięto hasło i wyłączono logowanie biometryczne."
          : "Od teraz logowanie na to konto nie wymaga hasła.",
      });
      onRemoved?.();
      onClose();
    } catch {
      notify({
        variant: "error",
        title: "Nie udało się usunąć hasła",
        category: NOTIFICATION_GROUPS.account,
        message: "Spróbuj ponownie za chwilę.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsSheet
      title={configured ? "Zmiana hasła" : "Ustaw hasło"}
      subtitle="Autoryzacja"
      height="72%"
      onClose={onClose}
    >
      {checking ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <>
          {!configured ? (
            <View
              style={[
                styles.infoBox,
                {
                  backgroundColor: colors.accentGlass,
                  borderColor: colors.borderGlass,
                },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={colors.accent}
              />
              <Text style={[styles.infoText, { color: colors.text }]}>
                Hasło zabezpieczy dostęp do Twojego konta i ustawień.
              </Text>
            </View>
          ) : null}

          {configured ? (
            <PasswordField
              label="Obecne hasło"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Wpisz obecne hasło"
            />
          ) : null}

          <PasswordField
            label="Nowe hasło"
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder={`Minimum ${PASSWORD_MIN_LENGTH} znaków`}
            isNew
          />

          <PasswordField
            label="Powtórz nowe hasło"
            value={confirmation}
            onChangeText={setConfirmation}
            placeholder="Powtórz hasło"
            isNew
          />

          <Pressable
            onPress={save}
            disabled={saving}
            style={({ pressed }) => [
              styles.saveButton,
              isWeb && webDialogStyles.submit,
              {
                backgroundColor: colors.accent,
                opacity: saving ? 0.6 : pressed ? 0.8 : 1,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={isWeb ? 16 : 19}
                  color="#ffffff"
                />
                <Text
                  style={[styles.saveText, isWeb && webDialogStyles.submitText]}
                >
                  {configured ? "Zmień hasło" : "Ustaw hasło"}
                </Text>
              </>
            )}
          </Pressable>

          {configured ? (
            <Pressable
              onPress={remove}
              disabled={saving}
              style={({ pressed }) => [
                styles.removeButton,
                isWeb && webDialogStyles.submit,
                {
                  borderColor: colors.negative,
                  opacity: saving ? 0.6 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons
                name="trash-outline"
                size={isWeb ? 16 : 18}
                color={colors.negative}
              />
              <Text
                style={[
                  styles.removeText,
                  isWeb && webDialogStyles.submitText,
                  { color: colors.negative },
                ]}
              >
                Usuń hasło
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
    </SettingsSheet>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: 48, alignItems: "center" },
  infoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 18,
  },
  infoText: { flex: 1, fontSize: 12, lineHeight: 18 },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
    marginTop: 8,
  },
  saveText: { color: "#ffffff", fontSize: 14, fontWeight: "800" },
  removeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 10,
  },
  removeText: { fontSize: 14, fontWeight: "700" },
});
