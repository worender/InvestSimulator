/**
 * Formularz tworzenia portfolio lub edycji jego nazwy.
 *
 * @module src/components/AddPortfolioSheet
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { hapticLight, hapticSelection } from "../haptics";
import type { Currency } from "../theme";
import { useTheme } from "../theme";
import {
  PORTFOLIO_PILLARS,
  type PortfolioPillarKey,
} from "../portfolio/pillars";
import { hexToHsv, hsvToHex } from "../settings/color";
import { SettingsSheet } from "./settings/SettingsSheet";
import { useWebDialog } from "./web/webDialogBase";
import { webDialogStyles } from "./web/webDialogStyles";

/**
 * Dane przekazywane po zatwierdzeniu formularza portfolio.
 */
export interface AddPortfolioInput {
  /** Nazwa portfolio po usunięciu białych znaków z początku i końca. */
  name: string;
  /** Waluta portfela. */
  currency: Currency;
  /** Filary, dla których mają powstać kategorie. */
  pillars: PortfolioPillarKey[];
}

/**
 * Właściwości {@link AddPortfolioSheet}.
 * @inline
 */
interface AddPortfolioSheetProps {
  /** Zamyka formularz bez zatwierdzania zmian. */
  onClose: () => void;
  /** Zatwierdza dane formularza. */
  onAdd: (input: AddPortfolioInput) => void;
  /** Czy trwa zapisywanie formularza. */
  submitting?: boolean;
  /** Tryb formularza: tworzenie portfolio albo edycja jego nazwy. */
  mode?: "create" | "edit";
  /** Wartości początkowe wyświetlane w trybie edycji. */
  initialValues?: {
    /** Bieżąca nazwa portfolio. */
    name: string;
    /** Bieżąca waluta portfolio. */
    currency: string;
    /** Filary aktualnie należące do portfolio. */
    pillars: PortfolioPillarKey[];
  };
}

/** Waluty, w których można założyć portfel. */
const CURRENCIES: Currency[] = ["PLN", "EUR", "USD"];

/**
 * Formularz tworzenia portfolio lub edycji jego nazwy.
 *
 * W trybie edycji nazwa pozostaje edytowalna, a waluta i filary są wyświetlane
 * jako niezmienne wartości początkowe.
 *
 * @param props Właściwości formularza.
 */
export function AddPortfolioSheet({
  onClose,
  onAdd,
  submitting = false,
  mode = "create",
  initialValues,
}: AddPortfolioSheetProps) {
  const { colors } = useTheme();
  const isWeb = useWebDialog();
  const isEditing = mode === "edit";
  const accentHsv = hexToHsv(colors.accent);
  const disabledAccent = hsvToHex(
    accentHsv.h,
    accentHsv.s,
    accentHsv.v * 0.72,
  );
  const [name, setName] = useState(initialValues?.name ?? "");
  const [currency, setCurrency] = useState<Currency>(
    () => CURRENCIES.find((option) => option === initialValues?.currency) ?? "PLN",
  );
  const [pillars, setPillars] = useState<PortfolioPillarKey[]>(
    initialValues?.pillars ?? [],
  );

  const togglePillar = (key: PortfolioPillarKey) => {
    hapticSelection();
    setPillars((current) =>
      current.includes(key)
        ? current.filter((pillar) => pillar !== key)
        : [...current, key],
    );
  };

  const submit = () => {
    const trimmedName = name.trim();
    if (!trimmedName || submitting) return;

    hapticLight();
    onAdd({
      name: trimmedName,
      currency,
      pillars,
    });
  };

  const canSubmit = name.trim().length > 0 && !submitting;
  const choiceStyle = (selected: boolean) => ({
    borderColor: isEditing
      ? selected
        ? disabledAccent
        : colors.borderGlass
      : selected
        ? colors.accent
        : "transparent",
    backgroundColor: isEditing
      ? colors.surfaceMuted
      : selected
        ? colors.accentGlass
        : "transparent",
  });
  const choiceColor = (selected: boolean) =>
    isEditing
      ? selected
        ? disabledAccent
        : colors.textMuted
      : selected
        ? colors.accent
        : colors.text;

  return (
    <SettingsSheet
      title={name.trim() || (isEditing ? "Edytuj portfel" : "Nowy portfel")}
      subtitle={isEditing ? "EDYTUJ PORTFEL" : "UTWÓRZ PORTFEL"}
      height="auto"
      onClose={onClose}
    >
      <Text style={[styles.label, { color: colors.textMuted }]}>NAZWA</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="np. Portfel emerytalny"
        placeholderTextColor={colors.textMuted}
        maxLength={40}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.background,
            borderWidth: 0,
          },
        ]}
      />

      <Text style={[styles.label, { color: colors.textMuted }]}>WALUTA</Text>
      <View style={styles.currencyRow}>
        {CURRENCIES.map((option) => {
          const selected = currency === option;
          return (
            <Pressable
              key={option}
              onPress={() => {
                hapticSelection();
                setCurrency(option);
              }}
              disabled={isEditing}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: isEditing }}
              style={[
                styles.currencyOption,
                choiceStyle(selected),
              ]}
            >
              <Text
                style={[
                  styles.currencyText,
                  { color: choiceColor(selected) },
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, { color: colors.textMuted }]}>
        FILARY PORTFELA
      </Text>
      <View style={styles.pillarsGrid}>
        {PORTFOLIO_PILLARS.map((pillar) => {
          const selected = pillars.includes(pillar.key);
          return (
            <Pressable
              key={pillar.key}
              onPress={() => togglePillar(pillar.key)}
              disabled={isEditing}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: isEditing }}
              style={[
                styles.pillarOption,
                choiceStyle(selected),
              ]}
            >
              <Ionicons
                name={pillar.icon}
                size={16}
                color={
                  isEditing ? choiceColor(selected) : colors.textMuted
                }
              />
              <Text
                style={[
                  styles.pillarText,
                  { color: choiceColor(selected) },
                ]}
              >
                {pillar.title}
              </Text>
              {selected ? (
                <Ionicons
                  name="checkmark-circle"
                  size={17}
                  color={choiceColor(true)}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={submit}
        disabled={!canSubmit}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.submit,
          isWeb && webDialogStyles.submit,
          {
            backgroundColor: colors.accent,
            opacity: !canSubmit ? 0.45 : pressed ? 0.8 : 1,
          },
        ]}
      >
        {submitting ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text
            style={[styles.submitText, isWeb && webDialogStyles.submitText]}
          >
            {isEditing ? "Zapisz zmiany" : "Dodaj portfel"}
          </Text>
        )}
      </Pressable>
    </SettingsSheet>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  currencyRow: { flexDirection: "row", gap: 8 },
  currencyOption: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  currencyText: { fontSize: 13, fontWeight: "700" },
  pillarsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pillarOption: {
    width: "48%",
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 10,
  },
  pillarText: { flex: 1, fontSize: 12, fontWeight: "700" },
  submit: {
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 20,
  },
  submitText: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
});
