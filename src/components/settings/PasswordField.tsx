/**
 * Pole hasła z przyciskiem pokaż/ukryj.
 *
 * @module src/components/settings/PasswordField
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from "react-native";
import { useTheme } from "../../theme";
import { useSettingsSheetKeyboard } from "./SettingsSheet";

/** Właściwości {@link PasswordField}. */
export type PasswordFieldProps = {
  /** Etykieta nad polem. */
  label: string;
  /** Aktualna wartość pola (komponent kontrolowany). */
  value: string;
  /** Wywoływane przy każdej zmianie tekstu. */
  onChangeText: (value: string) => void;
  /** Podpowiedź w pustym polu. */
  placeholder: string;
  /** Komunikat błędu wyświetlany pod polem; podświetla też obramowanie. */
  error?: string | null;
  /** `true` dla pól ustawiających nowe hasło — podpowiada menedżerom haseł. */
  isNew?: boolean;
  /** Wywoływane po naciśnięciu Enter / „Gotowe” na klawiaturze. */
  onSubmitEditing?: () => void;
};

/**
 * Pole hasła z przyciskiem pokaż/ukryj, wspólne dla arkusza hasła,
 * panelu zakładania konta i arkusza usuwania konta. W arkuszu ustawień
 * po fokusie przewija treść tak, żeby pole było nad klawiaturą.
 *
 * @param props - Zobacz {@link PasswordFieldProps}.
 */
export function PasswordField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  isNew = false,
  onSubmitEditing,
}: PasswordFieldProps) {
  const { colors } = useTheme();
  // W arkuszu przewija treść nad klawiaturę; poza arkuszem to no-op.
  const { scrollToInput } = useSettingsSheetKeyboard();
  const inputRef = useRef<TextInputInstance | null>(null);
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.fieldBlock}>
      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
        {label}
      </Text>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surfaceMutedGlass,
            borderColor: error ? colors.negative : colors.borderGlass,
          },
        ]}
      >
        <Ionicons name="lock-closed-outline" size={17} color={colors.accent} />
        <TextInput
          ref={inputRef}
          onFocus={() => scrollToInput(inputRef.current)}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={isNew ? "new-password" : "current-password"}
          textContentType={isNew ? "newPassword" : "password"}
          accessibilityLabel={label}
          onSubmitEditing={onSubmitEditing}
          style={[styles.input, { color: colors.text }]}
        />
        <Pressable
          onPress={() => setVisible((current) => !current)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={visible ? "Ukryj hasło" : "Pokaż hasło"}
        >
          <Ionicons
            name={visible ? "eye-off-outline" : "eye-outline"}
            size={18}
            color={colors.textMuted}
          />
        </Pressable>
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.negative }]}>{error}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldBlock: { marginBottom: 14 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    marginBottom: 7,
    marginLeft: 2,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    height: 48,
  },
  input: { flex: 1, fontSize: 14, height: 48 },
  error: { fontSize: 11, fontWeight: "600", marginTop: 6, marginLeft: 2 },
});
