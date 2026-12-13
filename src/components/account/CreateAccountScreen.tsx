/**
 * Pełnoekranowy wariant panelu zakładania konta (ekran logowania).
 *
 * @module src/components/account/CreateAccountScreen
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../theme";
import { useKeyboardShortcut } from "../../useKeyboardShortcut";
import {
  CreateAccountPanel,
  PANEL_MAX_WIDTH,
  type CreateAccountInput,
} from "./CreateAccountPanel";

/** Właściwości {@link CreateAccountScreen}. */
export type CreateAccountScreenProps = {
  /** Powrót bez tworzenia konta (przycisk, systemowe „wstecz”, Escape na webie). */
  onBack: () => void;
  /** Zapisuje konto; rzucony błąd zostaje pokazany w panelu. */
  onSubmit: (input: CreateAccountInput) => Promise<void>;
};

/**
 * Panel zakładania konta na pełnym ekranie — używany przed zalogowaniem,
 * gdy nie ma jeszcze nawigacji aplikacji ani arkuszy ustawień.
 *
 * Obsługuje systemowy przycisk „wstecz” (Android) i klawisz Escape (web),
 * uwzględnia wcięcia bezpiecznego obszaru i unosi treść nad klawiaturę.
 *
 * @param props - Zobacz {@link CreateAccountScreenProps}.
 */
export function CreateAccountScreen({
  onBack,
  onSubmit,
}: CreateAccountScreenProps) {
  const { colors } = useTheme();
  const { top, bottom } = useSafeAreaInsets();

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        onBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [onBack]);

  const onEscape = useCallback(() => onBack(), [onBack]);
  useKeyboardShortcut("Escape", onEscape);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.root, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: top + 16, paddingBottom: bottom + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Wróć do logowania"
            hitSlop={8}
            style={({ pressed }) => [
              styles.backButton,
              {
                backgroundColor: colors.surfaceMutedGlass,
                borderColor: colors.borderGlass,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
            <Text style={[styles.backText, { color: colors.text }]}>
              Logowanie
            </Text>
          </Pressable>

          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            Załóż konto
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Każde konto ma własny portfel startowy, ustawienia i listę
            obserwowanych instrumentów.
          </Text>

          <CreateAccountPanel onSubmit={onSubmit} autoFocus />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24 },
  // Na szerokich ekranach (web/tablet) formularz nie rozciąga się na całą szerokość.
  column: { width: "100%", maxWidth: PANEL_MAX_WIDTH, alignSelf: "center" },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 22,
  },
  backText: { fontSize: 13, fontWeight: "700" },
  title: { fontSize: 27, fontWeight: "800", letterSpacing: -0.6 },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
    marginBottom: 24,
  },
});
