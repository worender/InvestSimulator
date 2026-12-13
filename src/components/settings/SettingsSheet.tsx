/**
 * Wysuwany arkusz ustawień (podstawa formularzy w ustawieniach).
 *
 * @module src/components/settings/SettingsSheet
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import type { PropsWithChildren } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  findNodeHandle,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type TextInputInstance,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Reanimated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLockScreenWhileActive } from "../../interactionLock";
import { NotificationHost } from "../../notifications";
import { useTheme } from "../../theme";
import { toSentenceCase, useWebDialog, WebDialog } from "../web/WebDialog";

/**
 * Właściwości {@link SettingsSheet}.
 * @inline
 */
type SettingsSheetProps = PropsWithChildren<{
  /** Tytuł w nagłówku. */
  title: string;
  /** Podtytuł nad tytułem. */
  subtitle?: string;
  /** Wywoływane po zakończeniu animacji zamykania. */
  onClose: () => void;
  /** Wysokość arkusza (px, procent ekranu lub `"auto"`). */
  height?: `${number}%` | number | "auto";
  /** Dodatkowy dolny odstęp treści (px). */
  contentBottomPadding?: number;
  /** Dodatkowy poziomy odstęp treści (px). */
  contentHorizontalPadding?: number;
}>;

/** Wartość kontekstu klawiatury arkusza. */
type SettingsSheetKeyboardContextValue = {
  /** Przewija treść arkusza tak, by pole było widoczne nad klawiaturą. */
  scrollToInput: (input: TextInputInstance | null) => void;
};

/** Kontekst klawiatury arkusza; poza arkuszem `scrollToInput` nic nie robi. */
const SettingsSheetKeyboardContext =
  createContext<SettingsSheetKeyboardContextValue>({
    scrollToInput: () => undefined,
  });

/**
 * Dostęp do przewijania arkusza do pola z fokusem.
 *
 * @returns Wartość kontekstu klawiatury.
 */
export function useSettingsSheetKeyboard() {
  return useContext(SettingsSheetKeyboardContext);
}

/**
 * Okno formularza: na telefonie (i w wąskiej przeglądarce) arkusz wysuwany
 * od dołu, na szerokim ekranie w przeglądarce — wyśrodkowane okno
 * dialogowe ({@link WebDialog}).
 *
 * @param props Właściwości komponentu.
 */
export function SettingsSheet(props: SettingsSheetProps) {
  const isWebDialog = useWebDialog();

  if (isWebDialog) {
    // Arkusze prawie na cały ekran (np. lista kategorii) dostają szersze okno.
    // Wysokość zawsze dopasowuje się do treści (z limitem ekranu).
    const isTall =
      typeof props.height === "string" &&
      props.height !== "auto" &&
      parseFloat(props.height) >= 85;

    return (
      <WebDialog
        title={props.title}
        subtitle={props.subtitle && toSentenceCase(props.subtitle)}
        onClose={props.onClose}
        size={isTall ? "lg" : "md"}
        contentPaddingX={props.contentHorizontalPadding}
        contentPaddingBottom={props.contentBottomPadding}
      >
        {props.children}
      </WebDialog>
    );
  }

  return <MobileSettingsSheet {...props} />;
}

/**
 * Arkusz wysuwany od dołu w natywnym `Modal`, z przyciskiem zamknięcia.
 *
 * Zamyka się przyciskiem, dotknięciem tła, przeciągnięciem w dół lub przyciskiem
 * „wstecz”. Gdy klawiatura jest otwarta, zajmuje całą przestrzeń nad nią.
 * Zawiera `NotificationHost` i blokuje gesty ekranu pod spodem.
 *
 * @param props Właściwości komponentu.
 */
function MobileSettingsSheet({
  title,
  subtitle,
  onClose,
  height = "82%",
  contentBottomPadding,
  contentHorizontalPadding,
  children,
}: SettingsSheetProps) {
  const { colors } = useTheme();
  const { bottom, top } = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const translateY = useSharedValue(windowHeight);
  const sheetHeightAnimated = useSharedValue(windowHeight);
  const dragStart = useSharedValue(0);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const focusedInputRef = useRef<TextInputInstance | null>(null);

  useLockScreenWhileActive(true);

  const scrollToInput = useCallback((input: TextInputInstance | null) => {
    // Na webie nie ma klawiatury ekranowej, a `findNodeHandle` rzuca wyjątek.
    if (!input || Platform.OS === "web") return;
    focusedInputRef.current = input;

    const scroll = () => {
      const nodeHandle = findNodeHandle(input);
      if (nodeHandle == null) return;
      scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(
        nodeHandle,
        16,
        true,
      );
    };

    scroll();
    setTimeout(scroll, 320);
  }, []);

  const keyboardContextValue = useMemo(
    () => ({ scrollToInput }),
    [scrollToInput],
  );

  useEffect(() => {
    if (Platform.OS === "web") return undefined;

    const isIos = Platform.OS === "ios";
    const showSubscription = Keyboard.addListener(
      isIos ? "keyboardWillShow" : "keyboardDidShow",
      (event) => {
        setKeyboardHeight(event.endCoordinates.height);
        scrollToInput(focusedInputRef.current);
      },
    );
    const hideSubscription = Keyboard.addListener(
      isIos ? "keyboardWillHide" : "keyboardDidHide",
      () => {
        focusedInputRef.current = null;
        setKeyboardHeight(0);
      },
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [scrollToInput]);

  const isKeyboardOpen = keyboardHeight > 0;
  // Gdy klawiatura jest otwarta, arkusz zajmuje całą przestrzeń nad nią,
  // dzięki czemu aktywne pole tekstowe pozostaje widoczne.
  const sheetHeight: `${number}%` | number = isKeyboardOpen
    ? Platform.OS === "ios"
      ? Math.max(windowHeight - keyboardHeight - top, 0)
      : "100%"
    : height === "auto"
      ? Math.min(windowHeight - top, 82 + contentHeight + 12)
      : height;

  useEffect(() => {
    if (isKeyboardOpen) {
      const keyboardSheetHeight =
        Platform.OS === "ios"
          ? Math.max(windowHeight - keyboardHeight - top, 0)
          : windowHeight;
      sheetHeightAnimated.value = withTiming(keyboardSheetHeight, {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      });
      return;
    }

    const targetHeight =
      height === "auto"
        ? Math.min(windowHeight - top, 82 + contentHeight + 12)
        : typeof height === "number"
          ? height
          : (windowHeight * parseFloat(height)) / 100;
    sheetHeightAnimated.value = withTiming(targetHeight, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
    });
  }, [
    height,
    isKeyboardOpen,
    keyboardHeight,
    contentHeight,
    sheetHeightAnimated,
    top,
    windowHeight,
  ]);

  const finishClose = useCallback(() => {
    onClose();
  }, [onClose]);

  const closeThreshold = Math.max(windowHeight * 0.12, 96);

  const animateClose = useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability
    translateY.value = withTiming(
      windowHeight,
      { duration: 220, easing: Easing.out(Easing.cubic) },
      (finished) => {
        "worklet";
        if (finished) runOnJS(finishClose)();
      },
    );
  }, [finishClose, translateY, windowHeight]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    translateY.value = withTiming(0, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
    });
  }, [translateY]);

  const createDragGesture = useCallback(
    () =>
      Gesture.Pan()
        .activeOffsetY(12)
        .onStart(() => {
          cancelAnimation(translateY);
          dragStart.value = translateY.value;
        })
        .onUpdate((event) => {
          const dy = event.translationY;
          const offset = dy > 0 ? dy : Math.max(dy * 0.15, -14);
          translateY.value = Math.max(dragStart.value + offset, -14);
        })
        .onEnd((event) => {
          const shouldClose =
            translateY.value > closeThreshold ||
            (event.translationY > 32 && event.velocityY > 800);

          if (shouldClose) {
            const remaining = Math.max(windowHeight - translateY.value, 0);
            const duration = Math.min(Math.max(remaining * 0.35, 120), 260);
            translateY.value = withTiming(
              windowHeight,
              { duration, easing: Easing.out(Easing.cubic) },
              (finished) => {
                "worklet";
                if (finished) runOnJS(finishClose)();
              },
            );
          } else {
            translateY.value = withSpring(0, {
              damping: 24,
              stiffness: 240,
              mass: 0.9,
              overshootClamping: true,
            });
          }
        }),
    [closeThreshold, dragStart, finishClose, translateY, windowHeight],
  );

  const dragGesture = useMemo(() => createDragGesture(), [createDragGesture]);
  const headerDragGesture = useMemo(
    () => createDragGesture(),
    [createDragGesture],
  );

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    height: sheetHeightAnimated.value,
    transform: [{ translateY: translateY.value }],
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateY.value,
      [0, Math.max(windowHeight * 0.5, 1)],
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));

  const handleAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scaleX: interpolate(
          translateY.value,
          [0, 80],
          [1, 1.35],
          Extrapolation.CLAMP,
        ),
      },
    ],
    backgroundColor: interpolateColor(
      translateY.value,
      [0, 50],
      [colors.border, colors.accent],
    ),
  }));

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={animateClose}
      statusBarTranslucent
    >
      <NotificationHost />
      <GestureHandlerRootView style={styles.gestureRoot}>
        <KeyboardAvoidingView
          style={styles.gestureRoot}
          behavior={
            Platform.OS === "ios"
              ? "padding"
              : Platform.OS === "android"
                ? "height"
                : undefined
          }
        >
          <View
            style={[
              styles.modalRoot,
              {
                paddingTop: isKeyboardOpen && Platform.OS !== "ios" ? top : 0,
              },
            ]}
          >
            <Reanimated.View
              style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}
            >
              <Pressable
                style={[styles.backdrop, { backgroundColor: colors.backdrop }]}
                onPress={animateClose}
                accessibilityLabel="Zamknij ustawienia"
              />
            </Reanimated.View>

            <Reanimated.View
              style={[
                styles.sheet,
                {
                  height: sheetHeight,
                  backgroundColor: colors.background,
                  borderColor: colors.borderGlass,
                },
                sheetAnimatedStyle,
              ]}
            >
              <View
                style={[
                  styles.header,
                  { borderBottomColor: colors.borderGlass },
                ]}
              >
                <GestureDetector gesture={dragGesture}>
                  <View
                    style={styles.dragArea}
                    accessibilityHint="Przeciągnij w dół, aby zamknąć okno"
                  >
                    <Reanimated.View
                      style={[styles.dragHandle, handleAnimatedStyle]}
                    />
                  </View>
                </GestureDetector>

                <View style={styles.headerRow}>
                  <View style={styles.side} />

                  <GestureDetector gesture={headerDragGesture}>
                    <View style={styles.center}>
                      <Text
                        accessibilityRole="header"
                        numberOfLines={1}
                        style={[styles.headerTitle, { color: colors.text }]}
                      >
                        {title}
                      </Text>
                      {subtitle ? (
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.headerSubtitle,
                            { color: colors.textMuted },
                          ]}
                        >
                          {subtitle}
                        </Text>
                      ) : null}
                    </View>
                  </GestureDetector>

                  <View style={[styles.side, styles.sideRight]}>
                    <Pressable
                      onPress={animateClose}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel="Zamknij"
                    >
                      <Ionicons name="close" size={22} color={colors.accent} />
                    </Pressable>
                  </View>
                </View>
              </View>

              <SettingsSheetKeyboardContext.Provider
                value={keyboardContextValue}
              >
                <ScrollView
                  ref={scrollRef}
                  style={styles.content}
                  contentContainerStyle={[
                    styles.contentContainer,
                    {
                      paddingBottom:
                        contentBottomPadding ??
                        (height === "auto" ? 8 : 28 + bottom),
                      paddingHorizontal: contentHorizontalPadding ?? 20,
                    },
                  ]}
                  onContentSizeChange={(_width, nextHeight) => {
                    if (height === "auto") setContentHeight(nextHeight);
                  }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {children}
                </ScrollView>
              </SettingsSheetKeyboardContext.Provider>
            </Reanimated.View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  gestureRoot: { flex: 1 },
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    width: "100%",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  dragArea: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 10,
    paddingBottom: 10,
  },
  dragHandle: {
    width: 44,
    height: 5,
    borderRadius: 3,
  },
  header: {
    paddingBottom: 8,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  side: {
    width: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sideRight: {
    justifyContent: "flex-end",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    maxWidth: "100%",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginTop: 2,
  },
  content: { flex: 1 },
  contentContainer: {
    paddingHorizontal: 20,
    paddingTop: 18,
  },
});
