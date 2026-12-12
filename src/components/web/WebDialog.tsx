/**
 * Okno dialogowe w stylu strony internetowej — używane zamiast mobilnych
 * arkuszy wysuwanych od dołu, gdy aplikacja działa w przeglądarce na
 * szerokim ekranie (≥ 768 px, patrz {@link useWebDialog}).
 *
 * Wygląd: wyśrodkowane okno o ograniczonej szerokości, niewielkie
 * zaokrąglenie, cienka ramka i cień, nagłówek z tytułem po lewej
 * i przyciskiem „×”. Zamyka się przyciskiem, kliknięciem w tło lub
 * klawiszem Esc (obsługa Esc pochodzi z `Modal` w react-native-web).
 *
 * @module src/components/web/WebDialog
 */

import type { PropsWithChildren, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useLockScreenWhileActive } from "../../interactionLock";
import { NotificationHost } from "../../notifications";
import { useTheme } from "../../theme";
import {
  WEB_DIALOG,
  WEB_DIALOG_WIDTHS,
  WebDialogCloseButton,
  webDialogShadow,
  type WebDialogSize,
} from "./webDialogBase";

export * from "./webDialogBase";

/**
 * Animacja pojawiania i znikania okna: przezroczystość tła i okna oraz
 * lekkie powiększenie (0,98 → 1). Zwraca wartość animacji i funkcję
 * zamykającą, która wywołuje `onClosed` po zakończeniu animacji.
 */
export function useWebDialogAnimation(onClosed: () => void) {
  const [progress] = useState(() => new Animated.Value(0));
  const closingRef = useRef(false);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: WEB_DIALOG.enterMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress]);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    Animated.timing(progress, {
      toValue: 0,
      duration: WEB_DIALOG.exitMs,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start(() => onClosed());
  }, [onClosed, progress]);

  const cardStyle = {
    opacity: progress,
    transform: [
      {
        scale: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.98, 1],
        }),
      },
    ],
  };

  return { progress, close, cardStyle };
}

/**
 * Zamienia etykietę pisaną wielkimi literami („UTWÓRZ PORTFEL”) na zwykłe
 * zdanie („Utwórz portfel”). Inny tekst zwraca bez zmian. Nie używać dla
 * symboli instrumentów (np. „PKO · GPW”).
 */
export function toSentenceCase(text: string): string {
  const hasLetters = /\p{L}/u.test(text);
  if (!hasLetters || text !== text.toUpperCase()) return text;
  const lower = text.toLocaleLowerCase("pl-PL");
  return lower.charAt(0).toLocaleUpperCase("pl-PL") + lower.slice(1);
}

/**
 * Nagłówek okna: tytuł (i opcjonalny opis pod nim) po lewej, „×” po prawej.
 */
export function WebDialogHeader({
  title,
  subtitle,
  onClose,
  closeLabel,
  actions,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeLabel?: string;
  /** Dodatkowe przyciski przed „×” (np. zakładka). */
  actions?: ReactNode;
}) {
  const { colors } = useTheme();

  return (
    <View style={[styles.header, { borderBottomColor: colors.border }]}>
      <View style={styles.headerText}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.title, { color: colors.text }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={[styles.subtitle, { color: colors.textMuted }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.headerActions}>
        {actions}
        <WebDialogCloseButton onPress={onClose} label={closeLabel} />
      </View>
    </View>
  );
}

/** Właściwości {@link WebDialog}. */
type WebDialogProps = PropsWithChildren<{
  /** Tytuł w nagłówku. */
  title: string;
  /** Krótki opis pod tytułem. */
  subtitle?: string;
  /** Wywoływane po zakończeniu animacji zamykania. */
  onClose: () => void;
  /** Szerokość okna (domyślnie `md`). */
  size?: WebDialogSize;
  /** Stopka (np. przyciski akcji) — przyklejona pod przewijaną treścią. */
  footer?: ReactNode;
  /** Poziomy odstęp treści (domyślnie 24 px). */
  contentPaddingX?: number;
  /** Dolny odstęp treści (domyślnie 24 px). */
  contentPaddingBottom?: number;
  /** `false` — treść sama zarządza przewijaniem (np. zakładki z własnymi listami). */
  scrollable?: boolean;
  /** Okno zajmuje pełną dostępną wysokość (np. długi artykuł). */
  fullHeight?: boolean;
  /** Etykieta przycisku zamknięcia i tła (dla czytników ekranu). */
  closeLabel?: string;
  /** Dodatkowe przyciski w nagłówku, przed „×”. */
  headerActions?: ReactNode;
  /** Dodatkowy styl okna. */
  style?: StyleProp<ViewStyle>;
}>;

/**
 * Wyśrodkowane okno dialogowe dla wersji webowej.
 *
 * Zawiera `NotificationHost` (powiadomienia nad oknem) i blokuje gesty
 * ekranu pod spodem — tak jak mobilne arkusze, które zastępuje.
 */
export function WebDialog({
  title,
  subtitle,
  onClose,
  size = "md",
  footer,
  contentPaddingX = WEB_DIALOG.paddingX,
  contentPaddingBottom = 24,
  fullHeight = false,
  scrollable = true,
  closeLabel = "Zamknij",
  headerActions,
  style,
  children,
}: WebDialogProps) {
  const { colors, mode } = useTheme();
  const { width, height } = useWindowDimensions();
  const { progress, close, cardStyle } = useWebDialogAnimation(onClose);

  useLockScreenWhileActive(true);

  const maxHeight = Math.max(height - WEB_DIALOG.viewportMargin * 2, 240);
  const cardWidth = Math.min(
    WEB_DIALOG_WIDTHS[size],
    width - WEB_DIALOG.viewportMargin * 2,
  );

  return (
    <Modal visible transparent animationType="none" onRequestClose={close}>
      <NotificationHost />
      <View style={styles.root}>
        {/* Przyciemnione tło — kliknięcie poza oknem je zamyka. */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.backdrop, opacity: progress },
          ]}
        >
          <Pressable
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            onPress={close}
            // Bez tabindex="0": globalny hover (WebGlobalStyles) nie rozjaśnia
            // tła po najechaniu, a Tab pomija tło (Esc nadal zamyka okno).
            tabIndex={-1}
            accessibilityLabel={closeLabel}
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.card,
            webDialogShadow(mode),
            {
              width: cardWidth,
              maxHeight,
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
            fullHeight && { height: maxHeight },
            cardStyle,
            style,
          ]}
        >
          <WebDialogHeader
            title={title}
            subtitle={subtitle}
            onClose={close}
            closeLabel={closeLabel}
            actions={headerActions}
          />
          {scrollable ? (
            <ScrollView
              style={styles.body}
              contentContainerStyle={{
                paddingHorizontal: contentPaddingX,
                paddingTop: 20,
                paddingBottom: contentPaddingBottom,
              }}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={styles.staticBody}>{children}</View>
          )}
          {footer ? (
            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              {footer}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: WEB_DIALOG.viewportMargin,
  },
  backdrop: { cursor: "auto" },
  card: {
    borderRadius: WEB_DIALOG.radius,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: WEB_DIALOG.paddingX,
    paddingRight: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerText: { flex: 1, minWidth: 0 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  title: {
    fontSize: 16,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  body: { flexShrink: 1 },
  staticBody: { flex: 1, minHeight: 0 },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    paddingHorizontal: WEB_DIALOG.paddingX,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
