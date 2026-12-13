/**
 * Komunikat o braku internetu. Na telefonie — pełnoekranowa karta, na
 * szerokim ekranie w przeglądarce — okno dialogowe. Użytkownik może
 * kontynuować offline.
 *
 * @module src/components/OfflineFeedbackComponent
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Linking from 'expo-linking';
import * as IntentLauncher from 'expo-intent-launcher';
import { useNetworkState } from 'expo-network';
import { useTheme } from '../theme';
import { useWebDialog } from './web/webDialogBase';
import {
  useWebDialogBackdropColor,
  useWebDialogCardColors,
  webDialogStyles,
} from './web/webDialogStyles';

/** Pokazuje komunikat, gdy urządzenie jest offline, dopóki użytkownik go nie zamknie. */
export default function OfflineFeedbackComponent() {
  const networkState = useNetworkState();
  const { colors } = useTheme();
  // Na szerokim ekranie w przeglądarce: przyciemniona strona i okno dialogowe
  // (jak pozostałe okna webowe) zamiast pełnoekranowej karty z telefonu.
  const isWeb = useWebDialog();
  const webCard = useWebDialogCardColors();
  const webBackdrop = useWebDialogBackdropColor();
  const [continueOffline, setContinueOffline] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const isOffline =
    networkState.isConnected === false ||
    networkState.isInternetReachable === false;

  if (!isOffline || continueOffline) return null;

  const openInternetSettings = async () => {
    setSettingsError(null);

    try {
      if (Platform.OS === 'android') {
        await IntentLauncher.startActivityAsync(
          IntentLauncher.ActivityAction.WIRELESS_SETTINGS,
        );
      } else if (Platform.OS === 'ios') {
        await Linking.openSettings();
      }
    } catch (error) {
      console.error('Nie udało się otworzyć ustawień sieci:', error);
      setSettingsError('Nie udało się otworzyć ustawień sieci.');
    }
  };

  return (
    <View
      style={[
        styles.overlay,
        { backgroundColor: colors.background },
        isWeb && [webDialogStyles.backdrop, webBackdrop],
      ]}
    >
      <View
        accessibilityViewIsModal
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.surfaceGlass,
          },
          isWeb && [webDialogStyles.card, webCard, styles.cardWeb],
        ]}
      >
        {isWeb ? (
          <View style={styles.titleRowWeb}>
            <Ionicons
              name="cloud-offline-outline"
              size={20}
              color={colors.warning}
            />
            <Text
              accessibilityRole="header"
              style={[styles.titleWeb, { color: colors.text }]}
            >
              Brak dostępu do internetu
            </Text>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: colors.surfaceGlass },
              ]}
            >
              <Ionicons
                name="cloud-offline-outline"
                size={32}
                color={colors.accent}
              />
            </View>

            <Text style={[styles.title, { color: colors.text }]}>
              Brak dostępu do internetu
            </Text>
          </>
        )}
        <Text
          style={[
            styles.message,
            { color: colors.textMuted },
            isWeb && webDialogStyles.text,
          ]}
        >
          Aplikacja może korzystać z ostatnio zapisanych danych. Mogą być
          historyczne i nieaktualne.
        </Text>

        {(Platform.OS === 'android' || Platform.OS === 'ios') && (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => void openInternetSettings()}
              style={({ pressed }) => [
                styles.settingsButton,
                {
                  borderColor: colors.accent,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
            >
              <Text style={[styles.settingsButtonText, { color: colors.accent }]}>
                Otwórz ustawienia internetu
              </Text>
            </Pressable>
            {Platform.OS === 'ios' && (
              <Text style={[styles.settingsHint, { color: colors.textMuted }]}>
                W Ustawieniach wybierz Wi‑Fi, aby połączyć się z internetem.
              </Text>
            )}
          </>
        )}
        {settingsError && (
          <Text
            style={[
              styles.settingsError,
              { color: colors.negative },
              isWeb && webDialogStyles.text,
            ]}
          >
            {settingsError}
          </Text>
        )}

        <View style={[styles.continueWrap, isWeb && webDialogStyles.actions]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setContinueOffline(true)}
            style={({ pressed }) => [
              styles.continueButton,
              isWeb && [webDialogStyles.button, styles.continueButtonWeb],
              {
                backgroundColor: colors.accent,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.continueButtonText,
                isWeb && webDialogStyles.buttonText,
              ]}
            >
              Korzystaj z danych historycznych
            </Text>
          </Pressable>
        </View>

        {Platform.OS === 'android' && (
          <Pressable
            accessibilityRole="button"
            onPress={() => BackHandler.exitApp()}
            style={({ pressed }) => [
              styles.exitButton,
              {
                borderColor: colors.textMuted,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <Text style={[styles.exitButtonText, { color: colors.text }]}>
              Wyjdź z aplikacji
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 2000,
    elevation: 2000,
  },
  card: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    gap: 16,
    maxWidth: 420,
    padding: 24,
    width: '100%',
  },
  cardWeb: {
    gap: 8,
  },
  titleRowWeb: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  titleWeb: {
    fontSize: 16,
    fontWeight: '600',
  },
  iconContainer: {
    alignItems: 'center',
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  settingsButton: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    width: '100%',
  },
  settingsButtonText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  settingsHint: {
    fontSize: 12,
    marginTop: -8,
    textAlign: 'center',
  },
  settingsError: {
    fontSize: 12,
    textAlign: 'center',
  },
  // Opakowanie przycisku — na telefonie przycisk nadal ma pełną szerokość karty.
  continueWrap: {
    alignSelf: 'stretch',
  },
  continueButton: {
    alignItems: 'center',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    width: '100%',
  },
  // Na webie przycisk dopasowany do etykiety (bez mobilnych 100% i 48 px).
  continueButtonWeb: {
    minHeight: 0,
    width: 'auto',
  },
  continueButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  exitButton: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    width: '100%',
  },
  exitButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
