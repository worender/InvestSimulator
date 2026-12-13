/**
 * Ekran „Ustawienia”.
 *
 * @module src/app/(tabs)/settings
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { BlurTargetView } from "expo-blur";
import Constants from "expo-constants";
import * as LocalAuthentication from "expo-local-authentication";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PANEL_HEADER_HEIGHT, PanelHeader } from "../../components/PanelHeader";
import { AccentColorPicker } from "../../components/settings/AccentColorPicker";
import { CreateAccountSheet } from "../../components/account/CreateAccountSheet";
import { DeleteAccountSheet } from "../../components/account/DeleteAccountSheet";
import { AccountFormSheet } from "../../components/settings/AccountFormSheet";
import { AccountSwitcher } from "../../components/settings/AccountSwitcher";
import { useAvatarPicker } from "../../components/settings/useAvatarPicker";
import {
  ChoiceSlider,
  type ChoiceOption,
} from "../../components/settings/ChoiceSlider";
import { ColorPickerSheet } from "../../components/settings/ColorPickerSheet";
import { ConfirmDialog } from "../../components/settings/ConfirmDialog";
import { PasswordSheet } from "../../components/settings/PasswordSheet";
import {
  SettingsCategory,
  SettingsNested,
  SettingsRow,
} from "../../components/settings/SettingsPrimitives";
import { SettingsToggle } from "../../components/settings/SettingsToggle";
import {
  deleteLocalDatabase,
  type CustomAccentColor,
} from "../../database/database";
import { hasPassword } from "../../database/passwords";
import { FALLBACK_RATES } from "../../displayCurrency";
import { NOTIFICATION_GROUPS, notify } from "../../notificationBus";
import { NOTIFICATION_CATEGORY_OPTIONS } from "../../settings/notificationSettings";
import {
  useTheme,
  type Currency,
  type FontSizePreference,
  type ThemeMode,
} from "../../theme";
import { useLayoutMode } from "../../useLayoutMode";
import { useResetOnPanelBlur } from "../../useResetOnPanelBlur";
import { useScrollAwareNavigation } from "../../useScrollAwareNavigation";

/** Opcje trybu kolorystycznego. */
const THEME_OPTIONS: ChoiceOption<ThemeMode>[] = [
  { key: "light", label: "Jasny" },
  { key: "dark", label: "Ciemny" },
];

/** Opcje rozmiaru czcionki (S / M / L). */
const FONT_OPTIONS: ChoiceOption<FontSizePreference>[] = [
  { key: "small", label: "S" },
  { key: "medium", label: "M" },
  { key: "large", label: "L" },
];

/** Opcje waluty rozliczeniowej. */
const CURRENCY_OPTIONS: ChoiceOption<Currency>[] = [
  { key: "PLN", label: "PLN" },
  { key: "EUR", label: "EUR" },
  { key: "USD", label: "USD" },
];

/** Waluty pokazywane w sekcji „Kursy walut”. */
const RATE_CURRENCIES = [
  { code: "EUR", name: "Euro" },
  { code: "USD", name: "Dolar amerykański" },
] as const;

/**
 * Ekran „Ustawienia”.
 *
 * Kategorie:
 * - **Konto** — przełączanie, dodawanie i edycja kont (`AccountSwitcher`, `AccountFormSheet`).
 * - **Wygląd** — tryb jasny/ciemny, rozmiar czcionki, kolor akcentu (także własne kolory).
 * - **Autoryzacja** — nazwa konta, hasło (`PasswordSheet`), zdjęcie profilowe, logowanie biometrią.
 * - **Powiadomienia** — główny przełącznik i kategorie powiadomień.
 * - **Rynek** — tryb „Wiele walut”, waluta rozliczeniowa i bieżące kursy EUR/USD.
 *
 * Na dole: wylogowanie, opuszczenie aplikacji (na Androidzie zamyka aplikację,
 * gdzie indziej pokazuje komunikat) i usunięcie lokalnej bazy danych (po
 * potwierdzeniu; baza powstaje od nowa przy następnym uruchomieniu).
 *
 * Parametry trasy: `section=account` przewija do sekcji konta, a
 * `openAccounts=1` otwiera listę kont (używane przez `AccountMenu`).
 */
export default function SettingsScreen() {
  const {
    mode,
    colors,
    setMode,
    toggleMode,
    accent,
    setAccent,
    customAccents,
    addCustomAccent,
    updateCustomAccent,
    defaultCurrency,
    setDefaultCurrency,
    multiCurrency,
    setMultiCurrency,
    fontSizePreference,
    setFontSizePreference,
    accounts,
    activeAccount,
    switchAccount,
    addAccount,
    updateAccount,
    notificationsEnabled,
    setNotificationsEnabled,
    notificationCategories,
    setNotificationCategory,
    biometricEnabled,
    setBiometricEnabled,
    loggedIn,
    logout,
    rates,
    ratesUpdatedAt,
    ratesLoading,
    refreshRates,
  } = useTheme();
  const { bottom, top } = useSafeAreaInsets();
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const scrollNav = useScrollAwareNavigation();
  const { isDesktop, isWeb } = useLayoutMode();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const router = useRouter();
  const { pick: pickAvatar, cropper: avatarCropper } = useAvatarPicker();
  const params = useLocalSearchParams<{
    section?: string;
    openAccounts?: string;
    addAccount?: string;
  }>();
  const isDark = mode === "dark";
  const appName = Constants.expoConfig?.name ?? "InvestSimulator";

  const [accountListOpen, setAccountListOpen] = useState(false);
  const [accountSectionY, setAccountSectionY] = useState(0);
  const [ratesOpen, setRatesOpen] = useState(false);
  const [fontSizeDraft, setFontSizeDraft] = useState<FontSizePreference | null>(
    null,
  );
  const [currencyDraft, setCurrencyDraft] = useState<Currency | null>(null);
  const fontSizeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currencyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fontSizeValue = fontSizeDraft ?? fontSizePreference;
  const currencyValue = currencyDraft ?? defaultCurrency;
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [editAccountOpen, setEditAccountOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordConfigured, setPasswordConfigured] = useState(false);
  const [colorPickerTarget, setColorPickerTarget] = useState<
    { mode: "add" } | { mode: "edit"; custom: CustomAccentColor } | null
  >(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [resetDatabaseOpen, setResetDatabaseOpen] = useState(false);

  // Po opuszczeniu zakładki listy w panelu wracają do stanu początkowego.
  useResetOnPanelBlur(() => {
    setAccountListOpen(false);
    setRatesOpen(false);
  });

  useEffect(() => {
    let active = true;
    if (!activeAccount) return;

    hasPassword(activeAccount.id).then((value) => {
      if (active) setPasswordConfigured(value);
    });

    return () => {
      active = false;
    };
  }, [activeAccount]);

  useEffect(() => {
    if (params.openAccounts !== "1") return;

    const timeout = setTimeout(() => {
      setAccountListOpen(true);
      router.setParams({ openAccounts: undefined });
    }, 0);

    return () => clearTimeout(timeout);
  }, [params.openAccounts, router]);

  // Wejście z menu konta („Dodaj konto”) otwiera od razu panel zakładania konta.
  useEffect(() => {
    if (params.addAccount !== "1") return;

    const timeout = setTimeout(() => {
      setAddAccountOpen(true);
      router.setParams({ addAccount: undefined });
    }, 0);

    return () => clearTimeout(timeout);
  }, [params.addAccount, router]);

  useEffect(() => {
    if (params.section !== "account" || accountSectionY <= 0) return;

    const timeout = setTimeout(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(accountSectionY - PANEL_HEADER_HEIGHT - top - 8, 0),
        animated: true,
      });
      router.setParams({ section: undefined });
    }, 160);

    return () => clearTimeout(timeout);
  }, [accountSectionY, params.section, router, top]);

  // Animacja przełączenia ustawień aplikacji, jest niezależna od
  // renderowania. Renderowanie zmian ustawień odbywa się z opóźnieniem.
  useEffect(
    () => () => {
      if (fontSizeTimer.current) clearTimeout(fontSizeTimer.current);
      if (currencyTimer.current) clearTimeout(currencyTimer.current);
    },
    [],
  );

  const scheduleFontSize = (next: FontSizePreference) => {
    setFontSizeDraft(next);
    if (fontSizeTimer.current) clearTimeout(fontSizeTimer.current);
    fontSizeTimer.current = setTimeout(() => {
      void setFontSizePreference(next);
    }, 140);
  };

  const scheduleCurrency = (next: Currency) => {
    setCurrencyDraft(next);
    if (currencyTimer.current) clearTimeout(currencyTimer.current);
    currencyTimer.current = setTimeout(() => {
      void setDefaultCurrency(next);
    }, 90);
  };

  const changeAvatar = async () => {
    let avatarUri: string | null;
    try {
      avatarUri = await pickAvatar();
    } catch {
      notify({
        variant: "error",
        title: "Nie udało się wczytać zdjęcia",
        category: NOTIFICATION_GROUPS.account,
        message: "Spróbuj wybrać inny plik (PNG, JPG lub WebP).",
      });
      return;
    }
    if (!avatarUri) return;

    // Błąd zapisu zgłasza już updateAccount — nie pokazujemy wtedy sukcesu.
    if (!(await updateAccount({ avatar_uri: avatarUri }))) return;
    notify({
      variant: "success",
      title: "Zdjęcie profilowe zmienione",
      category: NOTIFICATION_GROUPS.account,
      message: "Nowe zdjęcie jest już widoczne na Twoim koncie.",
    });
  };

  const toggleBiometrics = async (enabled: boolean) => {
    if (Platform.OS === "web") return;
    if (!enabled) {
      await setBiometricEnabled(false);
      return;
    }

    if (!activeAccount) return;
    const configured = await hasPassword(activeAccount.id);
    if (!configured) {
      notify({
        variant: "warning",
        title: "Najpierw ustaw hasło",
        category: NOTIFICATION_GROUPS.account,
        message: "Logowanie biometryczne wymaga ustawionego hasła do konta.",
      });
      setPasswordOpen(true);
      return;
    }

    const hardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();

    if (!hardware || !enrolled) {
      notify({
        variant: "warning",
        title: "Biometria niedostępna",
        message:
          "To urządzenie nie ma skonfigurowanego odcisku palca ani rozpoznawania twarzy.",
      });
      return;
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: "Włącz logowanie biometryczne",
      cancelLabel: "Anuluj",
    });

    if (!result.success) {
      notify({
        variant: "info",
        title: "Biometria nie została włączona",
        message: "Potwierdź tożsamość, aby korzystać z logowania biometrią.",
      });
      return;
    }

    await setBiometricEnabled(true);
    notify({
      variant: "success",
      title: "Biometria włączona",
      message: "Możesz logować się do aplikacji odciskiem palca lub twarzą.",
    });
  };

  const confirmLeave = () => {
    setLeaveOpen(false);
    if (Platform.OS === "android") {
      BackHandler.exitApp();
      return;
    }
    notify({
      variant: "info",
      title: "Do zobaczenia!",
      message: `Możesz teraz zamknąć ${appName}.`,
    });
  };

  const resetDatabase = async () => {
    try {
      await deleteLocalDatabase();
      setResetDatabaseOpen(false);

      notify({
        variant: "success",
        title: "Baza została usunięta",
        message: "Uruchom aplikację ponownie, aby utworzyć bazę od początku.",
      });
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się usunąć bazy",
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    }
  };

  const customAccent = /^#[0-9a-f]{6}$/i.test(accent)
    ? accent
    : mode === "dark"
      ? "#58a6ff"
      : "#0969da";

  const formatRate = (code: string) =>
    (rates[code] ?? FALLBACK_RATES[code] ?? 1).toLocaleString("pl-PL", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    });

  const ratesUpdatedLabel = ratesUpdatedAt
    ? new Date(ratesUpdatedAt).toLocaleTimeString("pl-PL", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  if (!loggedIn) return null;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <PanelHeader
        blurTarget={blurTargetRef}
        title="Ustawienia"
        left={
          <Pressable
            onPress={() => {
              void toggleMode();
            }}
            accessibilityLabel={
              isDark ? "Włącz tryb jasny" : "Włącz tryb ciemny"
            }
            hitSlop={8}
          >
            <Ionicons
              name={isDark ? "sunny-outline" : "moon-outline"}
              size={22}
              color={colors.accent}
            />
          </Pressable>
        }
        right={
          <Pressable
            onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}
            accessibilityLabel="Przewiń do akcji konta"
            hitSlop={8}
          >
            <Ionicons
              name="information-circle-outline"
              size={24}
              color={colors.textMuted}
            />
          </Pressable>
        }
      />

      <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
        <ScrollView
          ref={scrollRef}
          style={{ backgroundColor: colors.background }}
          contentContainerStyle={[
            styles.content,
            isDesktop && styles.contentDesktop,
            {
              paddingBottom: 38 + bottom,
              paddingTop: top + PANEL_HEADER_HEIGHT + 8,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={isWeb}
          {...scrollNav}
        >
          <AccountSwitcher
            accounts={accounts}
            activeAccountId={activeAccount?.id}
            expanded={accountListOpen}
            onToggle={() => setAccountListOpen((current) => !current)}
            onSelect={(account) => {
              setAccountListOpen(false);
              if (account.id !== activeAccount?.id) {
                setFontSizeDraft(null);
                setCurrencyDraft(null);
                void switchAccount(account.id);
              }
            }}
            onAdd={() => {
              setAccountListOpen(false);
              setAddAccountOpen(true);
            }}
          />

          <SettingsCategory title="Wygląd">
            <SettingsRow
              icon={isDark ? "moon-outline" : "sunny-outline"}
              title="Tryb aplikacji"
              subtitle={
                isDark
                  ? "Ciemny motyw dopasowany do wieczoru"
                  : "Jasny motyw do pracy w dzień"
              }
              right={
                <ChoiceSlider
                  options={THEME_OPTIONS}
                  value={mode}
                  onChange={(next) => {
                    if (next !== mode) void setMode(next);
                  }}
                />
              }
            />

            <SettingsRow
              icon="text-outline"
              title="Rozmiar czcionki"
              subtitle="Skaluje tekst w całej aplikacji"
              right={
                <ChoiceSlider
                  options={FONT_OPTIONS}
                  value={fontSizeValue}
                  onChange={(next) => {
                    if (next !== fontSizeValue) {
                      scheduleFontSize(next);
                    }
                  }}
                />
              }
            />

            <SettingsRow
              icon="color-palette-outline"
              title="Kolor akcentu"
              subtitle="Przyciski, ikony i aktywne elementy"
              last
            />
            <View
              style={[
                styles.swatchArea,
                { borderTopColor: colors.borderGlass },
              ]}
            >
              <AccentColorPicker
                accent={accent}
                customAccents={customAccents}
                onChange={(next) => {
                  void setAccent(next);
                }}
                onAddCustom={() => setColorPickerTarget({ mode: "add" })}
                onEditCustom={(custom) =>
                  setColorPickerTarget({ mode: "edit", custom })
                }
              />
            </View>
          </SettingsCategory>

          <View
            onLayout={(event) => setAccountSectionY(event.nativeEvent.layout.y)}
          >
            <SettingsCategory title="Autoryzacja">
              <SettingsRow
                icon="person-outline"
                title="Nazwa konta"
                subtitle={activeAccount?.username}
                right={
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.textMuted}
                  />
                }
                onPress={() => setEditAccountOpen(true)}
              />

              <SettingsRow
                icon="lock-closed-outline"
                title="Hasło"
                subtitle={
                  passwordConfigured
                    ? "Zmień hasło do swojego konta"
                    : "Ustaw hasło, aby zabezpieczyć konto"
                }
                right={
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.textMuted}
                  />
                }
                onPress={() => setPasswordOpen(true)}
              />

              <SettingsRow
                icon="image-outline"
                title="Zdjęcie profilowe"
                subtitle={
                  activeAccount?.avatar_uri
                    ? "Zmień lub usuń obecne zdjęcie"
                    : "Dodaj zdjęcie do swojego konta"
                }
                right={
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.textMuted}
                  />
                }
                onPress={() => {
                  void changeAvatar();
                }}
                last={Platform.OS === "web"}
              />

              {Platform.OS !== "web" ? (
                <SettingsRow
                  icon="finger-print-outline"
                  title="Logowanie biometrią"
                  subtitle={
                    !passwordConfigured
                      ? "Wymaga ustawienia hasła do konta"
                      : biometricEnabled
                        ? "Odcisk palca lub rozpoznawanie twarzy"
                        : "Włącz szybsze logowanie"
                  }
                  right={
                    <SettingsToggle
                      value={biometricEnabled}
                      onChange={(value) => {
                        void toggleBiometrics(value);
                      }}
                      accessibilityLabel="Logowanie biometrią"
                    />
                  }
                  last
                />
              ) : null}
            </SettingsCategory>
          </View>

          <SettingsCategory title="Powiadomienia">
            <SettingsRow
              icon="notifications-outline"
              title="Powiadomienia"
              subtitle={
                notificationsEnabled
                  ? "Włączone - wybierz interesujące Cię kategorie"
                  : "Wyłączone - nie będziesz otrzymywać alertów"
              }
              right={
                <SettingsToggle
                  value={notificationsEnabled}
                  onChange={(value) => {
                    void setNotificationsEnabled(value);
                  }}
                  accessibilityLabel="Powiadomienia"
                />
              }
              last={!notificationsEnabled}
            />

            <SettingsNested expanded={notificationsEnabled}>
              {NOTIFICATION_CATEGORY_OPTIONS.map((option, index) => (
                <SettingsRow
                  key={option.key}
                  icon={option.icon}
                  title={option.label}
                  subtitle={
                    option.available
                      ? option.description
                      : `${option.description} — niedostępne`
                  }
                  disabled={!option.available}
                  right={
                    <SettingsToggle
                      value={
                        option.available && notificationCategories[option.key]
                      }
                      onChange={(value) => {
                        void setNotificationCategory(option.key, value);
                      }}
                      disabled={!option.available}
                      accessibilityLabel={`Powiadomienia: ${option.label}`}
                    />
                  }
                  last={index === NOTIFICATION_CATEGORY_OPTIONS.length - 1}
                />
              ))}
            </SettingsNested>
          </SettingsCategory>

          <SettingsCategory title="Rynek">
            <SettingsRow
              icon="layers-outline"
              title="Wiele walut"
              subtitle={
                multiCurrency
                  ? "Ceny pokazywane są w walucie instrumentu"
                  : "Wszystkie ceny przeliczane na wybraną walutę"
              }
              right={
                <SettingsToggle
                  value={multiCurrency}
                  onChange={(value) => {
                    if (!value) setCurrencyDraft(null);
                    void setMultiCurrency(value);
                  }}
                  accessibilityLabel="Wiele walut"
                />
              }
            />

            {!multiCurrency ? (
              <SettingsRow
                icon="cash-outline"
                title="Waluta rozliczeniowa"
                subtitle="Kurs przeliczany na bieżąco"
                right={
                  <ChoiceSlider
                    options={CURRENCY_OPTIONS}
                    value={currencyValue}
                    onChange={(next) => {
                      if (next !== currencyValue) {
                        scheduleCurrency(next);
                      }
                    }}
                  />
                }
              />
            ) : null}

            <SettingsRow
              icon="refresh-outline"
              title="Kursy walut"
              subtitle="Aktualne kursy EUR i USD względem złotego"
              right={
                <Ionicons
                  name={ratesOpen ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={colors.textMuted}
                />
              }
              onPress={() => setRatesOpen((open) => !open)}
              last={!ratesOpen}
            />

            <SettingsNested expanded={ratesOpen}>
              {RATE_CURRENCIES.map(({ code, name }) => (
                <View
                  key={code}
                  style={[
                    styles.rateRow,
                    { borderBottomColor: colors.borderGlass },
                  ]}
                >
                  <View style={styles.rateCopy}>
                    <Text style={[styles.rateCode, { color: colors.text }]}>
                      1 {code}
                    </Text>
                    <Text
                      style={[styles.rateName, { color: colors.textMuted }]}
                    >
                      {name}
                    </Text>
                  </View>
                  <Text style={[styles.rateValue, { color: colors.text }]}>
                    {formatRate(code)} zł
                  </Text>
                </View>
              ))}

              <Pressable
                onPress={() => {
                  void refreshRates();
                }}
                disabled={ratesLoading}
                accessibilityRole="button"
                accessibilityLabel="Odśwież kursy walut"
                accessibilityState={{ disabled: ratesLoading }}
                style={({ pressed }) => [
                  styles.rateRefresh,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons
                  name={ratesLoading ? "sync" : "refresh-outline"}
                  size={18}
                  color={colors.accent}
                />
                <View style={styles.rateRefreshCopy}>
                  <Text
                    style={[styles.rateRefreshTitle, { color: colors.text }]}
                  >
                    Odśwież kursy
                  </Text>
                  <Text
                    style={[
                      styles.rateRefreshMeta,
                      { color: colors.textMuted },
                    ]}
                  >
                    {ratesLoading
                      ? "Pobieranie najnowszych danych..."
                      : ratesUpdatedLabel
                        ? `Ostatnia aktualizacja: ${ratesUpdatedLabel}`
                        : "Dane orientacyjne - pobierz aktualne kursy"}
                  </Text>
                </View>
                {ratesLoading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : null}
              </Pressable>
            </SettingsNested>
          </SettingsCategory>

          <View style={styles.accountActions}>
            <Pressable
              onPress={() => setLogoutOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Wyloguj"
              style={({ pressed }) => [
                styles.logoutButton,
                {
                  borderColor: colors.negative,
                  backgroundColor: pressed
                    ? colors.negativeGlass
                    : "transparent",
                },
              ]}
            >
              <Ionicons
                name="log-out-outline"
                size={19}
                color={colors.negative}
              />
              <Text style={[styles.logoutText, { color: colors.negative }]}>
                Wyloguj
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setDeleteAccountOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Usuń konto"
              style={({ pressed }) => [
                styles.logoutButton,
                {
                  borderColor: colors.negative,
                  backgroundColor: pressed
                    ? colors.negativeGlass
                    : "transparent",
                },
              ]}
            >
              <Ionicons
                name="person-remove-outline"
                size={19}
                color={colors.negative}
              />
              <Text style={[styles.logoutText, { color: colors.negative }]}>
                Usuń konto
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setLeaveOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Opuść ${appName}`}
              style={({ pressed }) => [
                styles.leaveButton,
                {
                  backgroundColor: colors.negative,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Ionicons name="exit-outline" size={20} color="#ffffff" />
              <Text style={styles.leaveText}>Opuść {appName}</Text>
            </Pressable>

            <Pressable
              onPress={() => setResetDatabaseOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Usuń lokalną bazę danych"
              style={({ pressed }) => [
                styles.logoutButton,
                {
                  borderColor: colors.negative,
                  backgroundColor: pressed
                    ? colors.negativeGlass
                    : "transparent",
                },
              ]}
            >
              <Ionicons
                name="trash-outline"
                size={19}
                color={colors.negative}
              />
              <Text style={[styles.logoutText, { color: colors.negative }]}>
                Usuń lokalną bazę danych
              </Text>
            </Pressable>
            {__DEV__ ? (
              <Pressable
                onPress={() => router.push("../database-test")}
                accessibilityRole="button"
                accessibilityLabel="Testuj bazę danych"
                style={({ pressed }) => [
                  styles.logoutButton,
                  {
                    borderColor: colors.accent,
                    backgroundColor: pressed
                      ? colors.accentGlass
                      : "transparent",
                  },
                ]}
              >
                <Ionicons
                  name="flask-outline"
                  size={19}
                  color={colors.accent}
                />
                <Text style={[styles.logoutText, { color: colors.accent }]}>
                  Testuj bazę danych
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View>
            <Text
              style={{
                color: colors.textMuted,
                fontSize: 12,
                textAlign: "center",
                marginTop: 24,
              }}
            >
              {appName} v{Constants.expoConfig?.version ?? "?.?.?"}
            </Text>
          </View>
        </ScrollView>
      </BlurTargetView>

      {avatarCropper}

      {deleteAccountOpen && activeAccount ? (
        <DeleteAccountSheet
          account={activeAccount}
          isLastAccount={accounts.length <= 1}
          onClose={() => setDeleteAccountOpen(false)}
          onDeleted={(username) => {
            setFontSizeDraft(null);
            setCurrencyDraft(null);
            notify({
              variant: "success",
              title: "Konto usunięte",
              category: NOTIFICATION_GROUPS.account,
              message: `Konto ${username} i jego dane zostały usunięte.`,
            });
          }}
        />
      ) : null}

      {addAccountOpen ? (
        <CreateAccountSheet
          onClose={() => setAddAccountOpen(false)}
          onSubmit={async ({ name, avatarUri, password, biometric }) => {
            const profile = await addAccount({
              username: name,
              avatarUri,
              password,
              biometric,
            });

            setFontSizeDraft(null);
            setCurrencyDraft(null);
            notify({
              variant: "success",
              title: "Konto utworzone",
              category: NOTIFICATION_GROUPS.account,
              message: `${profile.username} jest teraz aktywnym kontem.`,
            });
          }}
        />
      ) : null}

      {editAccountOpen ? (
        <AccountFormSheet
          title="Edytuj konto"
          subtitle="Profil"
          submitLabel="Zapisz zmiany"
          initialName={activeAccount?.username ?? ""}
          initialAvatar={activeAccount?.avatar_uri ?? null}
          onClose={() => setEditAccountOpen(false)}
          onSaved={async ({ name, avatarUri }) => {
            const success = await updateAccount({
              username: name,
              avatar_uri: avatarUri,
            });

            if (!success) return;

            notify({
              variant: "success",
              title: "Profil zaktualizowany",
              category: NOTIFICATION_GROUPS.account,
              message: "Zmiany zostały zapisane.",
            });
          }}
        />
      ) : null}

      {passwordOpen && activeAccount ? (
        <PasswordSheet
          userId={activeAccount.id}
          onClose={() => setPasswordOpen(false)}
          onSaved={() => setPasswordConfigured(true)}
          onRemoved={() => setPasswordConfigured(false)}
        />
      ) : null}

      {colorPickerTarget ? (
        <ColorPickerSheet
          initialColor={
            colorPickerTarget.mode === "edit"
              ? colorPickerTarget.custom.color
              : customAccent
          }
          title={
            colorPickerTarget.mode === "edit"
              ? "Edytuj własny kolor"
              : "Własny kolor akcentu"
          }
          subtitle={
            colorPickerTarget.mode === "edit"
              ? "Zmień zapisany kolor"
              : "Dodaj nowy kolor"
          }
          submitLabel={
            colorPickerTarget.mode === "edit"
              ? "Zapisz kolor"
              : "Dodaj ten kolor"
          }
          onClose={() => setColorPickerTarget(null)}
          onSelect={(color) => {
            const target = colorPickerTarget;
            setColorPickerTarget(null);

            if (target.mode === "edit") {
              void updateCustomAccent(target.custom.id, color).then((ok) => {
                if (ok) void setAccent(color);
              });
              return;
            }

            void addCustomAccent(color).then((ok) => {
              if (ok) void setAccent(color);
            });
          }}
        />
      ) : null}

      {logoutOpen ? (
        <ConfirmDialog
          title="Wylogować się?"
          message={`Zostaniesz wylogowany z konta ${activeAccount?.username ?? ""}. Twoje dane pozostaną zapisane na urządzeniu.`}
          confirmLabel="Wyloguj"
          icon="log-out-outline"
          destructive
          onConfirm={() => {
            setLogoutOpen(false);
            void logout();
          }}
          onClose={() => setLogoutOpen(false)}
        />
      ) : null}

      {leaveOpen ? (
        <ConfirmDialog
          title={`Opuścić ${appName}?`}
          message="Niedokończone zmiany w ustawieniach są już zapisane. Do zobaczenia!"
          confirmLabel="Opuść aplikację"
          icon="exit-outline"
          destructive
          onConfirm={confirmLeave}
          onClose={() => setLeaveOpen(false)}
        />
      ) : null}

      {resetDatabaseOpen ? (
        <ConfirmDialog
          title="Usunąć lokalną bazę danych?"
          message="Wszystkie dane zostaną usunięte, a aplikacja uruchomi się z pustą bazą."
          confirmLabel="Usuń bazę"
          icon="trash-outline"
          destructive
          onConfirm={resetDatabase}
          onClose={() => setResetDatabaseOpen(false)}
        />
      ) : null}

    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  blurTarget: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 24 },
  // Na desktopie treść w wyśrodkowanej kolumnie o ograniczonej szerokości
  contentDesktop: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 32,
  },
  swatchArea: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  swatchHint: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },
  rateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rateCopy: { flex: 1, minWidth: 0 },
  rateCode: {
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  rateName: {
    fontSize: 12,
    marginTop: 3,
  },
  rateValue: {
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  rateRefresh: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
  },
  rateRefreshCopy: { flex: 1, minWidth: 0 },
  rateRefreshTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  rateRefreshMeta: {
    fontSize: 12,
    marginTop: 3,
    lineHeight: 17,
  },
  accountActions: {
    marginTop: 48,
    marginBottom: 8,
    gap: 10,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 0.5,
  },
  logoutText: {
    fontSize: 14,
  },
  leaveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 50,
    borderRadius: 14,
  },
  leaveText: {
    color: "#ffffff",
    fontSize: 14,
  },
});
