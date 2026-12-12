/**
 * Modalne okno wyboru źródła zdjęcia profilowego (dla iOS i Androida).
 *
 * Na webie wybór pliku odbywa się bezpośrednio przez menedżer plików.
 * Na iOS i Androidzie wyświetla spójny, wyśrodkowany dialog dopasowany do motywu aplikacji.
 *
 * @module src/components/settings/AvatarSourceModal
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { BlurView } from "expo-blur";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { NotificationHost } from "../../notifications";
import {
  pickAvatar,
  pickAvatarFromDisk,
  pickAvatarFromLibrary,
  takeAvatarPhoto,
} from "../../settings/avatars";
import { useTheme } from "../../theme";

/**
 * Pojedyncza opcja źródła zdjęcia w {@link AvatarSourceModal}.
 * @inline
 */
type SourceOption = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

/**
 * Właściwości {@link AvatarSourceModal}.
 * @inline
 */
type AvatarSourceModalProps = {
  /** Wywoływane po wybraniu aparatu. */
  onPickCamera: () => void;
  /** Wywoływane po wybraniu galerii zdjęć. */
  onPickLibrary: () => void;
  /** Wywoływane po wybraniu pliku z dysku. */
  onPickDisk: () => void;
  /** Wywoływane po anulowaniu, dotknięciu tła lub przycisku „wstecz”. */
  onClose: () => void;
};

/**
 * Wyśrodkowane modalne okno wyboru źródła zdjęcia profilowego z ikonami
 * i neutralnym układem dopasowanym do motywu aplikacji.
 *
 * @param props Właściwości komponentu.
 */
export function AvatarSourceModal({
  onPickCamera,
  onPickLibrary,
  onPickDisk,
  onClose,
}: AvatarSourceModalProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === "dark";

  const options: SourceOption[] = [
    {
      key: "camera",
      label: "Zrób zdjęcie",
      icon: "camera-outline",
      onPress: onPickCamera,
    },
    {
      key: "library",
      label: "Wybierz z galerii",
      icon: "images-outline",
      onPress: onPickLibrary,
    },
    {
      key: "disk",
      label: "Wybierz z dysku",
      icon: "folder-outline",
      onPress: onPickDisk,
    },
  ];

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <NotificationHost />
      <View style={styles.backdrop}>
        <BlurView
          intensity={isDark ? 50 : 35}
          tint={isDark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zamknij okno wyboru zdjęcia"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />

        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark
                ? "rgba(24, 28, 38, 0.96)"
                : "rgba(255, 255, 255, 0.98)",
              borderColor: isDark
                ? "rgba(255, 255, 255, 0.12)"
                : "rgba(0, 0, 0, 0.08)",
            },
          ]}
        >
          <View
            style={[styles.iconCircle, { backgroundColor: colors.accentGlass }]}
          >
            <Ionicons name="image-outline" size={28} color={colors.accent} />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>
            Zdjęcie profilowe
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Wybierz źródło zdjęcia
          </Text>

          <View style={styles.options}>
            {options.map((option) => (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                onPress={option.onPress}
                style={({ pressed }) => [
                  styles.optionButton,
                  {
                    borderColor: colors.accent,
                    backgroundColor: pressed
                      ? colors.accentGlass
                      : "transparent",
                  },
                ]}
              >
                <Ionicons name={option.icon} size={19} color={colors.accent} />
                <Text style={[styles.optionLabel, { color: colors.accent }]}>
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.cancelButton,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Text style={[styles.cancelText, { color: colors.textMuted }]}>
              Anuluj
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Hook obsługujący wybór zdjęcia profilowego na wszystkich platformach:
 * - na webie otwiera wybór pliku z dysku,
 * - na iOS i Androidzie wyświetla spójny, wyśrodkowany {@link AvatarSourceModal}.
 *
 * @param onPicked Callback wywoływany z adresem wybranego zdjęcia.
 * @returns Funkcję `pick` uruchamiającą wybór oraz element `modal` do wyrenderowania w JSX.
 */
export function useAvatarPicker(onPicked: (uri: string) => void | Promise<void>) {
  const [open, setOpen] = useState(false);
  const onPickedRef = useRef(onPicked);
  useEffect(() => {
    onPickedRef.current = onPicked;
  }, [onPicked]);

  const runPicker = useCallback(async (action: () => Promise<string | null>) => {
    setOpen(false);
    const uri = await action();
    if (uri) {
      await onPickedRef.current(uri);
    }
  }, []);

  const pick = useCallback(async () => {
    if (Platform.OS === "web") {
      const uri = await pickAvatar();
      if (uri) {
        await onPickedRef.current(uri);
      }
      return;
    }

    setOpen(true);
  }, []);

  const modal = open ? (
    <AvatarSourceModal
      onPickCamera={() => {
        void runPicker(takeAvatarPhoto);
      }}
      onPickLibrary={() => {
        void runPicker(pickAvatarFromLibrary);
      }}
      onPickDisk={() => {
        void runPicker(pickAvatarFromDisk);
      }}
      onClose={() => setOpen(false)}
    />
  ) : null;

  return { pick, modal };
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 22,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 18,
  },
  options: {
    width: "100%",
    gap: 10,
  },
  optionButton: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 0.5,
  },
  optionLabel: {
    fontSize: 14,
    textAlign: "center",
  },
  cancelButton: {
    width: "100%",
    marginTop: 10,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
});
