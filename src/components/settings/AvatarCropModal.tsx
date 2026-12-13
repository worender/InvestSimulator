/**
 * Okno kadrowania zdjęcia profilowego (web).
 *
 * @module src/components/settings/AvatarCropModal
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentRef,
} from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  AVATAR_MAX_ZOOM,
  baseScale,
  clampOffset,
  clampZoom,
  computeAvatarCrop,
  type AvatarCrop,
} from "../../settings/avatarCrop";
import type { PickedImage } from "../../settings/avatars";
import { useTheme } from "../../theme";
import { useKeyboardShortcut } from "../../useKeyboardShortcut";

/** Właściwości {@link AvatarCropModal}. */
export type AvatarCropModalProps = {
  /** Wybrane zdjęcie wraz z wymiarami oryginału. */
  image: PickedImage;
  /** Zamyka okno bez zmiany avatara (przycisk, Escape, kliknięcie tła). */
  onCancel: () => void;
  /** Zwraca kwadratowy fragment oryginału w pikselach (zob. {@link computeAvatarCrop}). */
  onConfirm: (crop: AvatarCrop) => void;
};

const ZOOM_STEP = 0.5;
const THUMB_SIZE = 22;
// Przyciski −/+ (20 px) i odstępy (10 px) po obu stronach toru suwaka.
const SLIDER_SIDE_SPACE = 60;

/**
 * Okno kadrowania avatara: przeciąganie zdjęcia, przybliżanie (suwak, −/+,
 * kółko myszy, pinch) i powrót do środka. Okrąg pokazuje, co będzie widać
 * na avatarze. Gesty działają na wątku UI (Reanimated), a przesunięcie jest
 * ograniczane tak, żeby w kadrze nie pojawiło się puste tło.
 *
 * @param props - Zobacz {@link AvatarCropModalProps}.
 */
export function AvatarCropModal({
  image,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const viewport = Math.min(windowWidth - 72, 300);
  const { width: imageWidth, height: imageHeight } = image;
  const scale = baseScale(imageWidth, imageHeight, viewport);
  const trackWidth = viewport - SLIDER_SIDE_SPACE;

  const zoom = useSharedValue(1);
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const startZoom = useSharedValue(1);

  // Ustawia przybliżenie i od razu przycina przesunięcie do nowych granic,
  // żeby po oddaleniu w kadrze nie zostało puste tło.
  const applyZoom = useCallback(
    (next: number, animated: boolean) => {
      "worklet";
      const target = clampZoom(next);
      /* eslint-disable react-hooks/immutability */
      zoom.value = animated ? withTiming(target, { duration: 160 }) : target;
      offsetX.value = clampOffset(
        offsetX.value,
        imageWidth,
        scale,
        target,
        viewport,
      );
      offsetY.value = clampOffset(
        offsetY.value,
        imageHeight,
        scale,
        target,
        viewport,
      );
      /* eslint-enable react-hooks/immutability */
    },
    [imageHeight, imageWidth, offsetX, offsetY, scale, viewport, zoom],
  );

  const imageGesture = useMemo(() => {
    const pan = Gesture.Pan()
      .onStart(() => {
        "worklet";
        /* eslint-disable react-hooks/immutability */
        startX.value = offsetX.value;
        startY.value = offsetY.value;
        /* eslint-enable react-hooks/immutability */
      })
      .onUpdate((event) => {
        "worklet";
        /* eslint-disable react-hooks/immutability */
        offsetX.value = clampOffset(
          startX.value + event.translationX,
          imageWidth,
          scale,
          zoom.value,
          viewport,
        );
        offsetY.value = clampOffset(
          startY.value + event.translationY,
          imageHeight,
          scale,
          zoom.value,
          viewport,
        );
        /* eslint-enable react-hooks/immutability */
      });

    const pinch = Gesture.Pinch()
      .onStart(() => {
        "worklet";
        // eslint-disable-next-line react-hooks/immutability
        startZoom.value = zoom.value;
      })
      .onUpdate((event) => {
        "worklet";
        applyZoom(startZoom.value * event.scale, false);
      });

    return Gesture.Simultaneous(pan, pinch);
  }, [
    applyZoom,
    imageHeight,
    imageWidth,
    offsetX,
    offsetY,
    scale,
    startX,
    startY,
    startZoom,
    viewport,
    zoom,
  ]);

  // Suwak: dotknięcie lub przeciągnięcie ustawia przybliżenie wg pozycji na torze.
  const sliderGesture = useMemo(() => {
    const setFromX = (x: number) => {
      "worklet";
      const ratio = Math.min(Math.max(x / trackWidth, 0), 1);
      applyZoom(1 + ratio * (AVATAR_MAX_ZOOM - 1), false);
    };
    return Gesture.Pan()
      .minDistance(0)
      .onBegin((event) => {
        "worklet";
        setFromX(event.x);
      })
      .onUpdate((event) => {
        "worklet";
        setFromX(event.x);
      });
  }, [applyZoom, trackWidth]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: offsetX.value },
      { translateY: offsetY.value },
      { scale: zoom.value },
    ],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: ((zoom.value - 1) / (AVATAR_MAX_ZOOM - 1)) * trackWidth,
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          ((zoom.value - 1) / (AVATAR_MAX_ZOOM - 1)) * trackWidth -
          THUMB_SIZE / 2,
      },
    ],
  }));

  // Kółko myszy na webie przybliża i oddala zdjęcie.
  const viewportRef = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = viewportRef.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      applyZoom(zoom.value * Math.exp(-event.deltaY * 0.0015), false);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [applyZoom, zoom]);

  useKeyboardShortcut("Escape", onCancel);

  const recenter = () => {
    /* eslint-disable react-hooks/immutability */
    offsetX.value = withTiming(0, { duration: 160 });
    offsetY.value = withTiming(0, { duration: 160 });
    zoom.value = withTiming(1, { duration: 160 });
    /* eslint-enable react-hooks/immutability */
  };

  const confirm = () =>
    onConfirm(
      computeAvatarCrop({
        imageWidth,
        imageHeight,
        viewport,
        zoom: zoom.value,
        offsetX: offsetX.value,
        offsetY: offsetY.value,
      }),
    );

  const displayWidth = imageWidth * scale;
  const displayHeight = imageHeight * scale;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onCancel}>
      <GestureHandlerRootView style={styles.flex}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderGlass,
                width: viewport + 48,
              },
            ]}
          >
            <Text style={[styles.title, { color: colors.text }]}>
              Dopasuj zdjęcie
            </Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Przeciągnij, aby ustawić kadr. Przybliż suwakiem
              {Platform.OS === "web"
                ? " lub kółkiem myszy"
                : " lub dwoma palcami"}
              .
            </Text>

            <GestureDetector gesture={imageGesture}>
              <View
                ref={viewportRef}
                accessibilityLabel="Podgląd kadru zdjęcia"
                style={[
                  styles.viewport,
                  {
                    width: viewport,
                    height: viewport,
                    backgroundColor: colors.background,
                  },
                ]}
              >
                <Animated.Image
                  source={{ uri: image.uri }}
                  style={[
                    {
                      position: "absolute",
                      width: displayWidth,
                      height: displayHeight,
                      left: (viewport - displayWidth) / 2,
                      top: (viewport - displayHeight) / 2,
                      // Gest obsługuje okno podglądu; na webie zdjęcie nie
                      // może łapać myszy, bo przeglądarka zaczęłaby je „przeciągać”.
                      pointerEvents: "none",
                    },
                    imageStyle,
                  ]}
                />
                {/* Przyciemnienie poza okręgiem pokazuje kształt avatara. */}
                <View
                  pointerEvents="none"
                  style={[
                    styles.circleMask,
                    {
                      width: viewport,
                      height: viewport,
                      borderRadius: viewport / 2,
                      borderColor: colors.accent,
                    },
                  ]}
                />
              </View>
            </GestureDetector>

            <View style={[styles.zoomRow, { width: viewport }]}>
              <Pressable
                onPress={() => applyZoom(zoom.value - ZOOM_STEP, true)}
                accessibilityRole="button"
                accessibilityLabel="Oddal"
                hitSlop={8}
              >
                <Ionicons name="remove" size={20} color={colors.textMuted} />
              </Pressable>
              <GestureDetector gesture={sliderGesture}>
                <View
                  style={[styles.track, { width: trackWidth }]}
                  accessibilityRole="adjustable"
                  accessibilityLabel="Przybliżenie"
                >
                  <View
                    style={[
                      styles.trackLine,
                      { backgroundColor: colors.surfaceMutedGlass },
                    ]}
                  />
                  <Animated.View
                    style={[
                      styles.trackFill,
                      { backgroundColor: colors.accent },
                      fillStyle,
                    ]}
                  />
                  <Animated.View
                    style={[
                      styles.thumb,
                      {
                        backgroundColor: colors.accent,
                        borderColor: colors.surface,
                      },
                      thumbStyle,
                    ]}
                  />
                </View>
              </GestureDetector>
              <Pressable
                onPress={() => applyZoom(zoom.value + ZOOM_STEP, true)}
                accessibilityRole="button"
                accessibilityLabel="Przybliż"
                hitSlop={8}
              >
                <Ionicons name="add" size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <Pressable
              onPress={recenter}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.recenter,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="scan-outline" size={16} color={colors.accent} />
              <Text style={[styles.recenterText, { color: colors.accent }]}>
                Wyśrodkuj
              </Text>
            </Pressable>

            <View style={styles.actions}>
              <Pressable
                onPress={onCancel}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.button,
                  {
                    backgroundColor: colors.surfaceMutedGlass,
                    borderColor: colors.borderGlass,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text style={[styles.buttonText, { color: colors.text }]}>
                  Anuluj
                </Text>
              </Pressable>
              <Pressable
                onPress={confirm}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.button,
                  {
                    backgroundColor: colors.accent,
                    borderColor: colors.accent,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.buttonText, { color: "#ffffff" }]}>
                  Zastosuj
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    padding: 12,
  },
  card: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  title: { fontSize: 18, fontWeight: "800" },
  subtitle: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 16,
  },
  viewport: { overflow: "hidden", borderRadius: 16 },
  circleMask: {
    position: "absolute",
    left: 0,
    top: 0,
    borderWidth: 2,
    // Duży cień obrysu przyciemnia rogi poza okręgiem (działa na webie i natywnie).
    boxShadow: "0 0 0 400px rgba(0, 0, 0, 0.45)",
  },
  zoomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },
  track: { height: 28, justifyContent: "center" },
  trackLine: { height: 4, borderRadius: 2 },
  trackFill: { position: "absolute", left: 0, height: 4, borderRadius: 2 },
  thumb: {
    position: "absolute",
    left: 0,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
  },
  recenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    marginTop: 6,
  },
  recenterText: { fontSize: 13, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 10, marginTop: 10, width: "100%" },
  button: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 14, fontWeight: "800" },
});
