/**
 * Ekran logowania.
 *
 * @module src/components/settings/LoginScreen
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getSettings } from "../../database/database";
import {
  checkPassword,
  hasPassword,
  PASSWORD_UNREADABLE_MESSAGE,
} from "../../database/passwords";
import {
  hapticError,
  hapticSelection,
  hapticSuccess,
  hapticWarning,
} from "../../haptics";
import { NOTIFICATION_GROUPS, notify } from "../../notificationBus";
import { useTheme } from "../../theme";
import type { CreateAccountInput } from "../account/CreateAccountPanel";
import { CreateAccountScreen } from "../account/CreateAccountScreen";
import { AccountAvatar } from "./AccountAvatar";

/**
 * Ekran logowania pokazywany po wylogowaniu.
 *
 * Pozwala wybrać konto (domyślnie aktywne). Konto bez hasła loguje się od razu,
 * a konto z hasłem wymaga jego wpisania (`checkPassword`). Gdy w ustawieniach
 * włączono biometrię, dostępne jest też logowanie odciskiem palca lub twarzą
 * (`expo-local-authentication`). Logowanie przełącza aktywne konto (jeśli
 * wybrano inne) i oznacza użytkownika jako zalogowanego. Błędy są pokazywane
 * pod formularzem.
 */
export function LoginScreen() {
  const {
    colors,
    accounts,
    activeAccount,
    switchAccount,
    login,
    addAccount,
  } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const [selectedId, setSelectedId] = useState(
    () => activeAccount?.id ?? accounts[0]?.id ?? 1,
  );
  const [protectedAccount, setProtectedAccount] = useState(false);
  const [accountBiometricEnabled, setAccountBiometricEnabled] = useState(false);
  const [checkedAccountId, setCheckedAccountId] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const passwordInputRef = useRef<TextInputInstance | null>(null);
  const autoPromptedAccountRef = useRef<number | null>(null);
  const biometricInFlightRef = useRef(false);

  const selectedAccount =
    accounts.find((account) => account.id === selectedId) ?? accounts[0];
  const checkingAccount =
    Boolean(selectedAccount) && checkedAccountId !== selectedAccount?.id;

  useEffect(() => {
    let active = true;
    if (!selectedAccount) return;
    Promise.all([
      hasPassword(selectedAccount.id),
      getSettings(selectedAccount.id),
    ])
      .then(([hasPass, settings]) => {
        if (!active) return;
        setProtectedAccount(hasPass);
        setAccountBiometricEnabled(
          Platform.OS !== "web" && hasPass && settings?.biometric_enabled === 1,
        );
        setCheckedAccountId(selectedAccount.id);
      })
      .catch(() => {
        if (!active) return;
        // Bez odczytu stanu konta nie wolno zostawić wartości z poprzednio
        // wybranego konta (np. „bez hasła”) — wymagamy hasła. Konto bez hasła
        // i tak przejdzie, bo `checkPassword` zwraca dla niego `"ok"`.
        setProtectedAccount(true);
        setAccountBiometricEnabled(false);
        setCheckedAccountId(selectedAccount.id);
      });
    return () => {
      active = false;
    };
  }, [selectedAccount]);

  const finishLogin = useCallback(async () => {
    if (!selectedAccount) return;
    if (selectedAccount.id !== activeAccount?.id) {
      await switchAccount(selectedAccount.id);
    }
    await login();
    hapticSuccess();
  }, [selectedAccount, activeAccount?.id, switchAccount, login]);

  const signIn = async () => {
    if (!selectedAccount || checkingAccount) return;
    setLoading(true);
    setError(null);

    try {
      if (protectedAccount) {
        const result = await checkPassword(selectedAccount.id, password);
        if (result !== "ok") {
          hapticError();
          setError(
            result === "unreadable"
              ? PASSWORD_UNREADABLE_MESSAGE
              : "Nieprawidłowe hasło. Spróbuj ponownie.",
          );
          return;
        }
      }
      await finishLogin();
    } finally {
      setLoading(false);
    }
  };

  const signInWithBiometrics = useCallback(
    async (automatic = false) => {
      if (
        Platform.OS === "web" ||
        !selectedAccount ||
        !protectedAccount ||
        !accountBiometricEnabled ||
        biometricInFlightRef.current
      ) {
        return;
      }
      biometricInFlightRef.current = true;
      setLoading(true);
      setError(null);

      try {
        const available = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!available || !enrolled) {
          if (!automatic) {
            hapticWarning();
            setError("Biometria nie jest dostępna na tym urządzeniu.");
          }
          return;
        }

        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: "Zaloguj się do InvestSimulator",
          cancelLabel: "Anuluj",
          fallbackLabel: "Podaj hasło",
        });

        if (result.success) {
          await finishLogin();
          return;
        }

        if (result.error === "user_fallback") {
          passwordInputRef.current?.focus();
          return;
        }

        hapticWarning();
        Alert.alert(
          "Logowanie biometryczne nie powiodło się",
          "Nie udało się potwierdzić tożsamości. Możesz spróbować ponownie lub podać hasło.",
          [
            {
              text: "Spróbuj ponownie",
              onPress: () => {
                void signInWithBiometrics(false);
              },
            },
            {
              text: "Podaj hasło",
              style: "cancel",
              onPress: () => {
                passwordInputRef.current?.focus();
              },
            },
          ],
        );
      } finally {
        biometricInFlightRef.current = false;
        setLoading(false);
      }
    },
    [
      selectedAccount,
      protectedAccount,
      accountBiometricEnabled,
      finishLogin,
    ],
  );

  useEffect(() => {
    if (
      checkingAccount ||
      !selectedAccount ||
      !protectedAccount ||
      !accountBiometricEnabled
    ) {
      return;
    }
    if (autoPromptedAccountRef.current === selectedAccount.id) {
      return;
    }
    autoPromptedAccountRef.current = selectedAccount.id;
    void signInWithBiometrics(true);
  }, [
    checkingAccount,
    selectedAccount,
    protectedAccount,
    accountBiometricEnabled,
    signInWithBiometrics,
  ]);

  const closeCreateAccount = useCallback(() => setCreatingAccount(false), []);

  // Nowe konto zostaje zaznaczone, ale logowanie nadal wymaga potwierdzenia
  // przez użytkownika (automatyczne logowanie to osobne zadanie, issue #42).
  const createAccount = useCallback(
    async ({
      name,
      avatarUri,
      password: newPassword,
      biometric,
    }: CreateAccountInput) => {
      const profile = await addAccount({
        username: name,
        avatarUri,
        password: newPassword,
        biometric,
      });
      setSelectedId(profile.id);
      setPassword("");
      setError(null);
      setCreatingAccount(false);
      notify({
        variant: "success",
        title: "Konto utworzone",
        category: NOTIFICATION_GROUPS.account,
        message: `Zaloguj się na konto ${profile.username}.`,
      });
    },
    [addAccount],
  );

  if (creatingAccount) {
    return (
      <CreateAccountScreen
        onBack={closeCreateAccount}
        onSubmit={createAccount}
      />
    );
  }

  if (!selectedAccount) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.root, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: top + 34, paddingBottom: bottom + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.logo, { backgroundColor: colors.accentGlass }]}>
          <Ionicons name="trending-up" size={28} color={colors.accent} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>
          Witaj ponownie
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Wybierz konto i zaloguj się do InvestSimulator.
        </Text>

        <View
          style={[
            styles.accountList,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderGlass,
            },
          ]}
        >
          {accounts.map((account, index) => {
            const selected = account.id === selectedAccount.id;
            return (
              <Pressable
                key={account.id}
                onPress={() => {
                  hapticSelection();
                  setSelectedId(account.id);
                  setPassword("");
                  setError(null);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.accountRow,
                  {
                    borderBottomWidth:
                      index < accounts.length - 1
                        ? StyleSheet.hairlineWidth
                        : 0,
                    borderBottomColor: colors.borderGlass,
                    backgroundColor: selected
                      ? colors.accentGlass
                      : "transparent",
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <AccountAvatar
                  uri={account.avatar_uri}
                  name={account.username}
                  size={38}
                />
                <Text
                  style={[
                    styles.accountName,
                    { color: selected ? colors.accent : colors.text },
                  ]}
                >
                  {account.username}
                </Text>
                {selected ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={19}
                    color={colors.accent}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {protectedAccount ? (
          <View
            style={[
              styles.inputWrap,
              {
                backgroundColor: colors.surfaceMutedGlass,
                borderColor: colors.borderGlass,
              },
            ]}
          >
            <Ionicons
              name="lock-closed-outline"
              size={18}
              color={colors.accent}
            />
            <TextInput
              ref={passwordInputRef}
              value={password}
              onChangeText={setPassword}
              placeholder="Hasło do konta"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { color: colors.text }]}
              onSubmitEditing={signIn}
            />
          </View>
        ) : null}

        {error ? (
          <Text style={[styles.error, { color: colors.negative }]}>
            {error}
          </Text>
        ) : null}

        <Pressable
          onPress={signIn}
          disabled={loading || checkingAccount}
          style={({ pressed }) => [
            styles.primaryButton,
            {
              backgroundColor: colors.accent,
              opacity: loading || checkingAccount ? 0.6 : pressed ? 0.8 : 1,
            },
          ]}
        >
          {loading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Ionicons name="log-in-outline" size={20} color="#ffffff" />
              <Text style={styles.primaryText}>
                {protectedAccount ? "Zaloguj się" : "Kontynuuj"}
              </Text>
            </>
          )}
        </Pressable>

        {accountBiometricEnabled ? (
          <Pressable
            onPress={() => {
              void signInWithBiometrics(false);
            }}
            disabled={loading || checkingAccount}
            style={({ pressed }) => [
              styles.biometricButton,
              {
                borderColor: colors.borderGlass,
                backgroundColor: colors.surfaceMutedGlass,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons
              name="finger-print-outline"
              size={21}
              color={colors.accent}
            />
            <Text style={[styles.biometricText, { color: colors.text }]}>
              Zaloguj się biometrią
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setCreatingAccount(true)}
          disabled={loading}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.createAccountButton,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Ionicons name="person-add-outline" size={17} color={colors.accent} />
          <Text style={[styles.createAccountText, { color: colors.accent }]}>
            Utwórz nowe konto
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "center" },
  content: {
    paddingHorizontal: 24,
    alignItems: "stretch",
  },
  logo: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 18,
  },
  title: {
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.6,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 7,
    marginBottom: 24,
  },
  accountList: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    marginBottom: 16,
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  accountName: { flex: 1, fontSize: 14, fontWeight: "700" },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    marginBottom: 14,
  },
  input: { flex: 1, height: 50, fontSize: 14 },
  error: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 12,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 50,
    borderRadius: 14,
    marginTop: 4,
  },
  primaryText: { color: "#ffffff", fontSize: 15, fontWeight: "800" },
  biometricButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 10,
  },
  biometricText: { fontSize: 14, fontWeight: "700" },
  createAccountButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 44,
    marginTop: 14,
  },
  createAccountText: { fontSize: 14, fontWeight: "700" },
});
