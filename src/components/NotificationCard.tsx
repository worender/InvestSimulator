/**
 * Karta pojedynczego powiadomienia.
 *
 * @module src/components/NotificationCard
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { AppNotification, NotificationVariant } from '../notificationBus';
import { hapticLight } from '../haptics';
import { useTheme } from '../theme';
import { PANEL_HEADER_HEIGHT } from './PanelHeader';
import { useWebDialog, WEB_DIALOG, WebDialogCloseButton, webDialogShadow } from './web/webDialogBase';

/**
 * Właściwości {@link NotificationCard}.
 * @inline
 */
type NotificationCardProps = {
  /** Powiadomienie do wyświetlenia. */
  notification: AppNotification;
  /** Wywoływane po zakończeniu animacji zamykania. */
  onDismiss: () => void;
  /**
   * Pozostały czas wyświetlania (ms). Pozwala kontynuować odliczanie po przejściu
   * powiadomienia do warstwy modala zamiast zaczynać je od nowa.
   */
  duration?: number;
  /** Powiadomienie było już widoczne przed otwarciem modala — nie animujemy go ponownie. */
  alreadyShown?: boolean;
};

/** Sprężyna powrotu karty po puszczeniu, gdy nie zamknięto jej gestem. */
const SPRING_CONFIG = {
  damping: 24,
  stiffness: 240,
  mass: 0.9,
  overshootClamping: true,
};

/** Odległość (px), na jaką karta wyjeżdża w górę przy zamykaniu. */
const EXIT_DISTANCE = 220;

/** Ikona Ionicons dla każdego rodzaju powiadomienia. */
const VARIANT_ICONS: Record<NotificationVariant, keyof typeof Ionicons.glyphMap> = {
  error: 'alert-circle',
  success: 'checkmark-circle',
  warning: 'warning',
  info: 'information-circle',
};

/**
 * Karta powiadomienia wyświetlana w górnej części ekranu.
 *
 * Wjeżdża od góry, a po upływie czasu wyjeżdża w górę i wywołuje `onDismiss`.
 * Można ją zamknąć przeciągnięciem w górę (ponad 60 px lub szybkim ruchem);
 * podczas przeciągania odliczanie jest wstrzymane, a puszczona bez zamknięcia
 * wraca na miejsce i odlicza pełny czas od nowa. Kolor i ikona zależą od rodzaju.
 *
 * @param props Właściwości komponentu.
 */
export function NotificationCard({
  notification,
  onDismiss,
  duration,
  alreadyShown = false,
}: NotificationCardProps) {
  const { colors, mode } = useTheme();
  // Na szerokim ekranie w przeglądarce: okienko w prawym górnym rogu,
  // wjeżdżające z prawej, zamykane „×” (bez gestu przeciągania).
  const isWeb = useWebDialog();
  const [paused, setPaused] = useState(false);

  const translateY = useSharedValue(alreadyShown ? 0 : -EXIT_DISTANCE);
  const opacity = useSharedValue(alreadyShown ? 1 : 0);
  const isClosing = useSharedValue(0);

  const variantColor = {
    error: colors.negative,
    success: colors.positive,
    warning: colors.warning,
    info: colors.accent,
  }[notification.variant];

  const finishDismiss = useCallback(() => {
    onDismiss();
  }, [onDismiss]);

  // Animacja wejścia. Powiadomienie przeniesione do warstwy modala jest już
  // widoczne, więc od razu ustawiamy stan końcowy bez ponownego wywołania.
  useEffect(() => {
    if (alreadyShown) {
      translateY.value = 0;
      opacity.value = 1;
      return;
    }
    translateY.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
    opacity.value = withTiming(1, { duration: 200 });
  }, [alreadyShown, opacity, translateY]);

  const closeUp = useCallback(() => {
    if (isClosing.value) return;
    // eslint-disable-next-line react-hooks/immutability
    isClosing.value = 1;
    // eslint-disable-next-line react-hooks/immutability
    translateY.value = withTiming(
      -EXIT_DISTANCE,
      { duration: 220, easing: Easing.in(Easing.cubic) },
      (finished) => {
        'worklet';
        if (finished) {
          runOnJS(finishDismiss)();
        }
      },
    );
    // eslint-disable-next-line react-hooks/immutability
    opacity.value = withTiming(0, { duration: 200 });
  }, [finishDismiss, isClosing, opacity, translateY]);

  // Automatyczne zwijanie
  useEffect(() => {
    if (paused) return;
    const timeout = setTimeout(() => closeUp(), duration ?? notification.duration);
    return () => clearTimeout(timeout);
  }, [closeUp, duration, notification.duration, paused]);

  // Gest przeciągania w górę, aby zamknąć powiadomienie
  const createGesture = useCallback(
    () =>
      Gesture.Pan()
        .enabled(!isWeb)
        .activeOffsetY([-12, 12])
        .onStart(() => {
          cancelAnimation(translateY);
          cancelAnimation(opacity);
          runOnJS(setPaused)(true);
        })
        .onUpdate((event) => {
          const dy =
            Math.min(event.translationY, 0) + Math.max(event.translationY, 0) * 0.2;
          translateY.value = dy;
          opacity.value = interpolate(
            Math.abs(dy),
            [0, 220],
            [1, 0.4],
            Extrapolation.CLAMP,
          );
        })
        .onEnd((event) => {
          const closingUp = translateY.value < -60 || event.velocityY < -900;

          if (closingUp) {
            if (isClosing.value) return;
            isClosing.value = 1;
            runOnJS(hapticLight)();
            translateY.value = withTiming(
              -EXIT_DISTANCE,
              { duration: 200, easing: Easing.out(Easing.cubic) },
              (finished) => {
                'worklet';
                if (finished) {
                  runOnJS(finishDismiss)();
                }
              },
            );
            opacity.value = withTiming(0, { duration: 180 });
            return;
          }
          translateY.value = withSpring(0, SPRING_CONFIG);
          opacity.value = withTiming(1, { duration: 140 });
          runOnJS(setPaused)(false);
        }),
    [finishDismiss, isClosing, isWeb, opacity, translateY],
  );

  const gesture = useMemo(
    () =>
      createGesture(),
    [createGesture],
  );

  // Ta sama wartość animacji przesuwa kartę w górę (telefon) albo w prawo (web).
  const animatedStyle = useAnimatedStyle(() => ({
    transform: isWeb
      ? [{ translateX: -translateY.value }]
      : [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        onPointerEnter={isWeb ? () => setPaused(true) : undefined}
        onPointerLeave={isWeb ? () => setPaused(false) : undefined}
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderGlass,
          },
          isWeb && [
            styles.cardWeb,
            { backgroundColor: colors.background, borderColor: colors.border },
            webDialogShadow(mode),
          ],
          animatedStyle,
        ]}
      >
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: `${variantColor}1f` },
            isWeb && styles.iconWrapWeb,
          ]}
        >
          <Ionicons
            name={VARIANT_ICONS[notification.variant]}
            size={isWeb ? 18 : 20}
            color={variantColor}
          />
        </View>

        <View style={styles.copy}>
          <Text
            numberOfLines={2}
            style={[styles.title, { color: colors.text }, isWeb && styles.titleWeb]}
          >
            {notification.title}
          </Text>
          {notification.message ? (
            <Text
              numberOfLines={3}
              style={[styles.message, { color: colors.textMuted }, isWeb && styles.messageWeb]}
            >
              {notification.message}
            </Text>
          ) : null}
        </View>
        {isWeb ? (
          <WebDialogCloseButton onPress={closeUp} label="Zamknij powiadomienie" />
        ) : null}
      </Reanimated.View>
    </GestureDetector>
  );
}

/** Style karty powiadomienia. */
const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 14,
    elevation: 10,
  },
  cardWeb: {
    // Pod paskiem nagłówka, przy prawej krawędzi.
    width: 360,
    alignSelf: 'flex-end',
    marginTop: PANEL_HEADER_HEIGHT,
    borderRadius: WEB_DIALOG.radius,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 8,
    alignItems: 'flex-start',
    elevation: 0,
  },
  iconWrapWeb: {
    width: 20,
    height: 20,
    marginTop: 1,
    backgroundColor: 'transparent',
  },
  titleWeb: {
    fontWeight: '600',
    letterSpacing: 0,
  },
  messageWeb: {
    fontSize: 13,
    lineHeight: 18,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  message: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
});
