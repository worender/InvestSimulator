/**
 * Wspólna treść panelu zakładania konta: avatar, nazwa, opcjonalne hasło
 * i logowanie biometrią.
 *
 * Panel nie ma własnego kontenera — osadzają go `CreateAccountSheet`
 * (arkusz w ustawieniach) i `CreateAccountScreen` (pełny ekran przed
 * zalogowaniem).
 *
 * @module src/components/account/CreateAccountPanel
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import * as LocalAuthentication from "expo-local-authentication";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from "react-native";
import { USERNAME_MAX_LENGTH } from "../../database/checkSecurityParam";
import { USERNAME_TAKEN_MESSAGE } from "../../database/database";
import { isPasswordStorageAvailable } from "../../database/passwords";
import { useTheme } from "../../theme";
import { AccountAvatar } from "../settings/AccountAvatar";
import { PasswordField } from "../settings/PasswordField";
import { useSettingsSheetKeyboard } from "../settings/SettingsSheet";
import { SettingsToggle } from "../settings/SettingsToggle";
import { useAvatarPicker } from "../settings/useAvatarPicker";
import {
  hasFormErrors,
  PASSWORD_PLACEHOLDER,
  validateCreateAccountForm,
  type CreateAccountInput,
} from "./createAccountForm";

export type { CreateAccountInput } from "./createAccountForm";

/** Właściwości {@link CreateAccountPanel}. */
export type CreateAccountPanelProps = {
  /**
   * Zapisuje nowe konto. Rzucony błąd zostaje pokazany w panelu — komunikat
   * `USERNAME_TAKEN_MESSAGE` trafia pod pole nazwy, pozostałe pod formularz.
   */
  onSubmit: (input: CreateAccountInput) => Promise<void>;
  /** Tekst przycisku zapisu (domyślnie „Utwórz konto”). */
  submitLabel?: string;
  /** Ustawia kursor w polu nazwy po otwarciu panelu. */
  autoFocus?: boolean;
};

type Field = "name" | "password" | "confirmation";

/**
 * Maksymalna szerokość panelu konta (px). Na szerokich ekranach panel
 * jest wyśrodkowany i nie rozciąga się na całą szerokość.
 */
export const PANEL_MAX_WIDTH = 460;

/**
 * Formularz zakładania konta.
 *
 * - waliduje pola przez {@link validateCreateAccountForm} i pokazuje błędy pod polami;
 * - pole hasła pojawia się po włączeniu przełącznika „Hasło” (tylko gdy na urządzeniu
 *   da się zapisać hasło — SecureStore na telefonie, `localStorage` na webie);
 * - przełącznik „Logowanie biometrią” jest widoczny tylko na telefonie z czytnikiem
 *   i zapisanym odciskiem/twarzą; jego włączenie wymaga potwierdzenia biometrią;
 * - błąd `USERNAME_TAKEN_MESSAGE` z `onSubmit` trafia pod pole nazwy.
 *
 * @param props - Zobacz {@link CreateAccountPanelProps}.
 */
export function CreateAccountPanel({
  onSubmit,
  submitLabel = "Utwórz konto",
  autoFocus = false,
}: CreateAccountPanelProps) {
  const { colors } = useTheme();
  const { pick: pickAvatar, cropper } = useAvatarPicker();
  // W arkuszu przewija pole nad klawiaturę; na pełnym ekranie to no-op.
  const { scrollToInput } = useSettingsSheetKeyboard();
  const nameInputRef = useRef<TextInputInstance | null>(null);
  const [name, setName] = useState("");
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [touched, setTouched] = useState<Record<Field, boolean>>({
    name: false,
    password: false,
    confirmation: false,
  });
  const [nameTakenError, setNameTakenError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [passwordSupported, setPasswordSupported] = useState(false);
  const [useBiometric, setUseBiometric] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);

  useEffect(() => {
    let active = true;
    void isPasswordStorageAvailable().then((available) => {
      if (active) setPasswordSupported(available);
    });
    // Biometria tylko na telefonie z czytnikiem i zapisanym odciskiem/twarzą.
    if (Platform.OS !== "web") {
      void Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ])
        .then(([hardware, enrolled]) => {
          if (active) setBiometricSupported(hardware && enrolled);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  const withPassword = passwordSupported && usePassword;
  const withBiometric = withPassword && biometricSupported && useBiometric;

  // Włączenie wymaga potwierdzenia tożsamości — tak jak w ustawieniach konta.
  const toggleBiometric = async (enabled: boolean) => {
    if (!enabled) {
      setUseBiometric(false);
      return;
    }
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Włącz logowanie biometryczne",
        cancelLabel: "Anuluj",
      });
      if (result.success) setUseBiometric(true);
    } catch {
      setUseBiometric(false);
    }
  };

  const errors = useMemo(
    () =>
      validateCreateAccountForm({
        name,
        usePassword: withPassword,
        password,
        confirmation,
      }),
    [confirmation, name, password, withPassword],
  );

  const touch = (field: Field) =>
    setTouched((current) =>
      current[field] ? current : { ...current, [field]: true },
    );

  const nameError = (touched.name ? errors.name : undefined) ?? nameTakenError;
  const passwordError = touched.password ? errors.password : undefined;
  const confirmationError = touched.confirmation
    ? errors.confirmation
    : undefined;
  const nameLength = name.trim().length;

  const chooseAvatar = async () => {
    try {
      const picked = await pickAvatar();
      if (picked) setAvatarUri(picked);
    } catch {
      setFormError("Nie udało się wczytać zdjęcia. Spróbuj innego pliku.");
    }
  };

  const submit = async () => {
    if (saving) return;
    setTouched({ name: true, password: true, confirmation: true });
    setFormError(null);
    if (hasFormErrors(errors) || nameTakenError) return;

    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        avatarUri,
        password: withPassword ? password : null,
        biometric: withBiometric,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Spróbuj ponownie za chwilę.";
      if (message === USERNAME_TAKEN_MESSAGE) setNameTakenError(message);
      else setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.avatarBlock}>
        <AccountAvatar
          uri={avatarUri}
          name={name.trim() || "Konto"}
          size={88}
          accentBorder
        />
        <View style={styles.avatarActions}>
          <Pressable
            onPress={chooseAvatar}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.chipButton,
              {
                backgroundColor: colors.accentGlass,
                borderColor: colors.borderGlass,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="image-outline" size={17} color={colors.accent} />
            <Text style={[styles.chipText, { color: colors.accent }]}>
              {avatarUri ? "Zmień zdjęcie" : "Dodaj zdjęcie"}
            </Text>
          </Pressable>

          {avatarUri ? (
            <Pressable
              onPress={() => setAvatarUri(null)}
              accessibilityRole="button"
              accessibilityLabel="Usuń zdjęcie"
              style={({ pressed }) => [
                styles.chipButton,
                {
                  backgroundColor: colors.negativeGlass,
                  borderColor: colors.borderGlass,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons
                name="trash-outline"
                size={16}
                color={colors.negative}
              />
              <Text style={[styles.chipText, { color: colors.negative }]}>
                Usuń
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textMuted }]}>
          NAZWA KONTA
        </Text>
        <Text
          style={[
            styles.counter,
            {
              color:
                nameLength >= USERNAME_MAX_LENGTH
                  ? colors.negative
                  : colors.textMuted,
            },
          ]}
        >
          {nameLength}/{USERNAME_MAX_LENGTH}
        </Text>
      </View>
      <TextInput
        ref={nameInputRef}
        onFocus={() => scrollToInput(nameInputRef.current)}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setNameTakenError(null);
          setFormError(null);
        }}
        onBlur={() => touch("name")}
        placeholder="np. Konto inwestora"
        placeholderTextColor={colors.textMuted}
        maxLength={USERNAME_MAX_LENGTH}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        accessibilityLabel="Nazwa konta"
        returnKeyType={withPassword ? "next" : "done"}
        onSubmitEditing={withPassword ? undefined : submit}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surfaceMutedGlass,
            borderColor: nameError ? colors.negative : colors.borderGlass,
          },
        ]}
      />
      {nameError ? (
        <Text style={[styles.fieldError, { color: colors.negative }]}>
          {nameError}
        </Text>
      ) : (
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Nazwa będzie widoczna w ustawieniach i na ekranie logowania.
        </Text>
      )}

      {passwordSupported ? (
        <Pressable
          onPress={() => setUsePassword((current) => !current)}
          // Dostępny jest sam przełącznik; wiersz tylko powiększa obszar dotyku.
          accessible={false}
          style={[
            styles.passwordToggle,
            {
              backgroundColor: colors.surfaceMutedGlass,
              borderColor: colors.borderGlass,
            },
          ]}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={20}
            color={colors.accent}
          />
          <View style={styles.passwordToggleText}>
            <Text style={[styles.passwordToggleTitle, { color: colors.text }]}>
              Zabezpiecz hasłem
            </Text>
            <Text
              style={[
                styles.passwordToggleSubtitle,
                { color: colors.textMuted },
              ]}
            >
              Opcjonalne — hasło możesz też ustawić później w ustawieniach.
            </Text>
          </View>
          <SettingsToggle
            value={usePassword}
            onChange={setUsePassword}
            accessibilityLabel="Zabezpiecz konto hasłem"
          />
        </Pressable>
      ) : null}

      {withPassword ? (
        <View>
          <PasswordField
            label="HASŁO"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              touch("password");
            }}
            placeholder={PASSWORD_PLACEHOLDER}
            error={passwordError}
            isNew
          />
          <PasswordField
            label="POWTÓRZ HASŁO"
            value={confirmation}
            onChangeText={(value) => {
              setConfirmation(value);
              if (value.length >= password.length) touch("confirmation");
            }}
            placeholder="Powtórz hasło"
            error={confirmationError}
            isNew
            onSubmitEditing={submit}
          />
          {biometricSupported ? (
            <Pressable
              onPress={() => void toggleBiometric(!useBiometric)}
              accessible={false}
              style={[
                styles.passwordToggle,
                {
                  backgroundColor: colors.surfaceMutedGlass,
                  borderColor: colors.borderGlass,
                },
              ]}
            >
              <Ionicons
                name="finger-print-outline"
                size={20}
                color={colors.accent}
              />
              <View style={styles.passwordToggleText}>
                <Text
                  style={[styles.passwordToggleTitle, { color: colors.text }]}
                >
                  Logowanie biometrią
                </Text>
                <Text
                  style={[
                    styles.passwordToggleSubtitle,
                    { color: colors.textMuted },
                  ]}
                >
                  Loguj się odciskiem palca lub twarzą zamiast wpisywać hasło.
                </Text>
              </View>
              <SettingsToggle
                value={useBiometric}
                onChange={(value) => void toggleBiometric(value)}
                accessibilityLabel="Włącz logowanie biometrią"
              />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {formError ? (
        <Text
          style={[styles.formError, { color: colors.negative }]}
          accessibilityLiveRegion="polite"
        >
          {formError}
        </Text>
      ) : null}

      <Pressable
        onPress={submit}
        disabled={saving}
        accessibilityRole="button"
        accessibilityState={{ disabled: saving, busy: saving }}
        style={({ pressed }) => [
          styles.submitButton,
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
            <Ionicons name="person-add-outline" size={19} color="#ffffff" />
            <Text style={styles.submitText}>{submitLabel}</Text>
          </>
        )}
      </Pressable>
      {cropper}
    </View>
  );
}

const styles = StyleSheet.create({
  // Na szerokich ekranach (PC/tablet) formularz nie rozciąga się na całą
  // szerokość arkusza, tylko ma wygodną szerokość i jest wyśrodkowany.
  root: { width: "100%", maxWidth: PANEL_MAX_WIDTH, alignSelf: "center" },
  avatarBlock: { alignItems: "center", marginBottom: 22 },
  avatarActions: { flexDirection: "row", gap: 8, marginTop: 12 },
  chipButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: "700" },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 7,
    marginHorizontal: 2,
  },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  counter: { fontSize: 11, fontWeight: "600" },
  input: {
    height: 50,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: "600",
  },
  hint: { fontSize: 11, lineHeight: 16, marginTop: 8, marginBottom: 18 },
  fieldError: {
    fontSize: 11,
    fontWeight: "600",
    lineHeight: 16,
    marginTop: 8,
    marginBottom: 18,
  },
  passwordToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  passwordToggleText: { flex: 1 },
  passwordToggleTitle: { fontSize: 14, fontWeight: "700" },
  passwordToggleSubtitle: { fontSize: 11, lineHeight: 15, marginTop: 2 },
  formError: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 12,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
    marginTop: 4,
  },
  submitText: { color: "#ffffff", fontSize: 14, fontWeight: "800" },
});
