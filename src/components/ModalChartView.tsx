/**
 * Wysuwany modal z wykresem i danymi finansowymi instrumentu (ekran rynku i ekran główny).
 *
 * @module src/components/ModalChartView
 */

import { addFavoriteAsset, getFavoriteAsset, updateFavoriteAsset } from "@/database/database";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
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
import {
  buildFallbackFinancialData,
  enrichFinancialData,
  getCachedStockData,
  getStockData,
  StockFinancialData,
} from "../api/marketService";
import {
  convertForDisplay,
  displaySymbol,
  useDisplayCurrency,
} from "../displayCurrency";
import { useLockScreenWhileActive } from "../interactionLock";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";
import { NotificationHost } from "../notifications";
import { useTheme } from "../theme";
import { CategorySelector } from "./CategorySelector";
import type { ChartInterval } from "./ChartFullscreenModal";
import { Section } from "./Section";
import { Skeleton } from "./Skeleton";
import { StockCandleChart } from "./StockCandleChart";

/** Okresy do wyboru w sekcji „Zwrot”. */
const RETURN_PERIODS = [
  { key: "1Y", label: "1Y" },
  { key: "3Y", label: "3Y" },
  { key: "5Y", label: "5Y" },
] as const;

/**
 * Właściwości {@link ModalChartView}.
 * @inline
 */
interface ModalChartViewProps {
  /** Instrument: symbol (`stock`), tytuł, waluta, symbol waluty, giełda i opcjonalne dane finansowe. */
  instrument: {
    stock: string;
    title: string;
    currency: string;
    symbol: string;
    exchange: string;
    financialData?: StockFinancialData;
  };
  /** Dane finansowe przekazane z zewnątrz (mają pierwszeństwo przed `instrument.financialData`). */
  financialData?: StockFinancialData;
  /** Wywoływane po zakończeniu animacji zamykania. */
  onClose: () => void;
  /** Początkowy zakres wykresu — indeks w `CHART_RANGES`. */
  initialRangeIndex?: number;
  /** Początkowy interwał świec. */
  initialInterval?: ChartInterval;
}

/**
 * Formatuje kwotę w walucie wyświetlania (2 miejsca po przecinku).
 *
 * Ta sama funkcja co `formatCurrency` w `InstrumentDetails`; korzysta z globalnego
 * stanu walut, więc nie odświeża komponentu po zmianie ustawień.
 *
 * @param value Kwota w walucie źródłowej.
 * @param currencyCode Waluta źródłowa.
 * @returns Np. `"1 234,50 zł"`; `"-"`, gdy brak kwoty lub waluty.
 */
export const formatCurrency = (
  value?: number,
  currencyCode?: string,
): string => {
  if (value === undefined || currencyCode === undefined) return "-";
  const converted = convertForDisplay(value, currencyCode);
  const symbol = displaySymbol(currencyCode);
  return `${converted.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`;
};

/**
 * Formatuje wartość procentową z dwoma miejscami po przecinku.
 *
 * @param value Wartość w procentach.
 * @returns Np. `"12.50%"` (kropka dziesiętna); `"-"`, gdy brak wartości.
 */
export const formatPercent = (value?: number): string => {
  if (value === undefined) return "-";
  return `${value.toFixed(2)}%`;
};

/**
 * Formatuje datę po polsku z pełną nazwą miesiąca.
 *
 * @param dateString Data (np. ISO 8601).
 * @returns Np. `"15 sierpnia 2023"`; `"-"`, gdy brak daty.
 */
export const formatDate = (dateString?: string): string => {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString("pl-PL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

/**
 * Formatuje liczbę po polsku (separator tysięcy).
 *
 * @param value Liczba.
 * @returns Np. `"1 234 567"`; `"-"`, gdy brak wartości.
 */
export const formatNumber = (value?: number): string => {
  if (value === undefined || value === null) return "-";
  return value.toLocaleString("pl-PL");
};

/**
 * Formatuje wskaźnik z dwoma miejscami po przecinku.
 *
 * @param value Wartość wskaźnika.
 * @returns Np. `"12,34"`; `"-"`, gdy brak wartości lub `NaN`.
 */
export const formatRatio = (value?: number): string => {
  if (value === undefined || value === null || Number.isNaN(value)) return "-";
  return value.toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

/** Właściwości wiersza danych `DataItem`. */
interface DataItemProps {
  /** Etykieta (po lewej). */
  label: string;
  /** Wartość (po prawej). */
  value: string;
  /** Opcjonalna wartość podrzędna. */
  subValue?: string;
  /** Czy rysować linię oddzielającą (domyślnie `true`). */
  divider?: boolean;
}

/**
 * Pojedynczy wiersz danych finansowych z etykietą, wartością, opcjonalną
 * wartością podrzędną i linią podziału.
 *
 * @param props Właściwości wiersza.
 */
function DataItem({ label, value, subValue, divider = true }: DataItemProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        dataItemStyles.dataRow,
        divider && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.borderGlass,
        },
      ]}
    >
      <Text
        style={[
          dataItemStyles.dataLabel,
          { color: theme.colors.textMuted, fontSize: theme.fontSize.sm },
        ]}
      >
        {label}
      </Text>
      <View style={dataItemStyles.dataValueContainer}>
        <Text
          style={[
            dataItemStyles.dataValue,
            { color: theme.colors.text, fontSize: theme.fontSize.sm },
          ]}
        >
          {value}
        </Text>
        {subValue && (
          <Text
            style={[
              dataItemStyles.dataSubValue,
              {
                color: theme.colors.textMuted,
                fontSize: theme.fontSize.xs,
                marginLeft: theme.spacing.xs,
              },
            ]}
          >
            {subValue}
          </Text>
        )}
      </View>
    </View>
  );
}

/** Style wiersza `DataItem`. */
const dataItemStyles = StyleSheet.create({
  dataRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
  },
  dataLabel: {
    flex: 1,
  },
  dataValueContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  dataValue: {
    fontWeight: "500",
  },
  dataSubValue: {},
});

/**
 * Wysuwany od dołu modal z wykresem świecowym i danymi finansowymi instrumentu.
 *
 * Zawiera przycisk ulubionych (serce) zapisywany w bazie aktywnego konta
 * (`favorite_assets`; stan jest wczytywany 600 ms po otwarciu), wykres (`StockCandleChart`),
 * sekcję „Zwrot” (1Y / 3Y / 5Y) i sekcje danych finansowych jak w
 * `InstrumentDetails`. Dane są pobierane tak jak w `useInstrumentFinancialData`,
 * z tą różnicą, że najpierw pokazywana jest kopia z pamięci podręcznej
 * (`getCachedStockData`), jeśli istnieje. Modal zamyka się przeciągnięciem w dół
 * (powyżej 12% wysokości ekranu lub szybkim ruchem); blokuje gesty ekranu pod spodem.
 *
 * @param props Właściwości komponentu.
 */
export function ModalChartView({
  instrument,
  financialData: propFinancialData,
  onClose,
  initialRangeIndex,
  initialInterval,
}: ModalChartViewProps) {
  const theme = useTheme();
  const display = useDisplayCurrency();
  // Wersja formatowania powiązana z bieżącymi ustawieniami waluty
  const formatCurrency = (value?: number, currencyCode?: string): string => {
    if (value === undefined || currencyCode === undefined) return "-";
    const converted = display.convertForDisplay(value, currencyCode);
    const symbol = display.displaySymbol(currencyCode);
    return `${converted.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`;
  };

  // Blokuje gesty ekranu pod spodem
  useLockScreenWhileActive(true);

  const [financialData, setFinancialData] = useState<StockFinancialData | null>(
    propFinancialData ?? instrument.financialData ?? null,
  );
  const [loading, setLoading] = useState<boolean>(
    !propFinancialData && !instrument.financialData,
  );
  const [selectedReturnPeriod, setSelectedReturnPeriod] = useState<
    "1Y" | "3Y" | "5Y"
  >("1Y");

  // const { isWatched, toggle: toggleWatchlist } = useWatchlist();
  // const isFavorite = isWatched(instrument.stock);
  const [isFavorite, setIsFavorite] = useState(false);
  const { activeAccount } = theme;
  

  const [favScale] = useState(() => new Animated.Value(1));

  const { height: windowHeight } = useWindowDimensions();
  const translateY = useSharedValue(windowHeight);
  const dragStart = useSharedValue(0);
  const finishClose = useCallback(() => {
    onClose();
  }, [onClose]);

  // Próg przesunięcia, po którym modal zostanie zamknięty
  const closeThreshold = Math.max(windowHeight * 0.12, 96);

  const animateClose = useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability
    translateY.value = withTiming(
      windowHeight,
      { duration: 220, easing: Easing.out(Easing.cubic) },
      (finished) => {
        "worklet";
        if (finished) {
          runOnJS(finishClose)();
        }
      },
    );
  }, [finishClose, translateY, windowHeight]);

  useEffect(() => {
    let active = true;

    const timeout = setTimeout(() => {

      const loadFavoriteStatus = async () => {
        if (!activeAccount) {
          return;
        }
        const asset = await getFavoriteAsset(activeAccount.id, instrument.stock);
        
        
        if (active) {
          setIsFavorite(asset?.favorite === 1);
        }
      };
      void loadFavoriteStatus();
    }, 600);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [activeAccount, instrument.stock]);

  // Animacja wejścia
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
          // Przerwanie animacji wejścia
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
                if (finished) {
                  runOnJS(finishClose)();
                }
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
    [closeThreshold, finishClose, translateY, dragStart, windowHeight],
  );

  const dragGesture = useMemo(() => createDragGesture(), [createDragGesture]);
  const headerDragGesture = useMemo(
    () => createDragGesture(),
    [createDragGesture],
  );

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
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
      [theme.colors.border, theme.colors.accent],
    ),
  }));

  const toggleFavorite = async () => {
    Animated.sequence([
      Animated.timing(favScale, {
        toValue: 1.2,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.spring(favScale, {
        toValue: 1,
        friction: 3,
        useNativeDriver: true,
      }),
    ]).start();
    try {
      if (activeAccount !== null && activeAccount !== undefined) {
        const assets = await getFavoriteAsset(activeAccount.id, instrument.stock);
        

        if (assets) {
          await updateFavoriteAsset(activeAccount.id, instrument.stock);
          setIsFavorite((current) => !current);
        } else {
          await addFavoriteAsset(activeAccount.id, instrument.stock, 1);
          setIsFavorite(true);
        }
      }
    } catch (error) {
      console.error("Nie udało się zmienić statusu ulubionego aktywa:", error);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      let current: StockFinancialData | null | undefined =
        propFinancialData ??
        instrument.financialData ??
        getCachedStockData(instrument.stock, instrument.exchange);
      if (current) {
        if (isMounted) setFinancialData(current);
      } else {
        setLoading(true);
      }

      const refreshed = await getStockData(instrument.stock, instrument.exchange, {
        forceRefresh: true,
      });
      if (refreshed) {
        current = refreshed;
      } else if (current) {
        current = { ...current, isHistorical: true };
      }
      if (isMounted && current) {
        setFinancialData(current);
      }

      if (current) {
        const enriched = await enrichFinancialData(
          current,
          instrument.stock,
          instrument.exchange,
        );
        if (isMounted) {
          setFinancialData(enriched);
        }
      } else {
        const fallback = await buildFallbackFinancialData(
          instrument.stock,
          instrument.exchange,
          instrument.currency,
        );
        if (isMounted && fallback) {
          setFinancialData(fallback);
        } else if (isMounted) {
          notify({
            variant: "error",
            title: "Brak danych finansowych",
            category: NOTIFICATION_GROUPS.marketFinancials,
            message: `Nie udało się pobrać danych dla ${instrument.stock}. Wykres pozostaje dostępny.`,
          });
        }
      }

      if (isMounted) {
        setLoading(false);
      }
    };

    void loadData();

    return () => {
      isMounted = false;
      
    };
  }, [
    instrument.stock,
    instrument.exchange,
    instrument.currency,
    propFinancialData,
    instrument.financialData,
  ]);

  const periodReturn = useMemo(() => {
    if (!financialData) return undefined;
    switch (selectedReturnPeriod) {
      case "1Y":
        return financialData.performance1Y;
      case "3Y":
        return financialData.performance3Y;
      case "5Y":
        return financialData.performance5Y;
    }
  }, [financialData, selectedReturnPeriod]);

  // Stylesheet dla komponentu ModalChartView
  const styles = useMemo(
    () => ({
      gestureRoot: {
        flex: 1,
      },
      modalRoot: {
        flex: 1,
        justifyContent: "flex-end" as const,
      },
      backdrop: {
        ...StyleSheet.absoluteFill,
        backgroundColor: theme.colors.backdrop,
      },
      sheet: {
        height: "91%" as const,
        maxHeight: "91%" as const,
        backgroundColor: theme.colors.background,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderColor: theme.colors.borderGlass,
        overflow: "hidden" as const,
      },
      dragArea: {
        alignItems: "center" as const,
        justifyContent: "center" as const,
        paddingTop: 10,
        paddingBottom: 10,
      },
      dragHandle: {
        width: 44,
        height: 5,
        borderRadius: 3,
        backgroundColor: theme.colors.border,
      },
      header: {
        paddingBottom: 8,
        paddingHorizontal: theme.spacing.xl,
        borderBottomWidth: StyleSheet.hairlineWidth,
      },
      headerRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
      },
      side: {
        width: 40,
        flexDirection: "row" as const,
        alignItems: "center" as const,
      },
      sideRight: {
        justifyContent: "flex-end" as const,
      },
      center: {
        flex: 1,
        alignItems: "center" as const,
        justifyContent: "center" as const,
      },
      headerTitle: {
        maxWidth: "100%" as const,
        fontSize: 18,
        fontWeight: "700" as const,
        color: theme.colors.text,
        letterSpacing: -0.2,
      },
      headerSubtitle: {
        fontSize: theme.fontSize.xs,
        fontWeight: "700" as const,
        letterSpacing: 0.8,
        textTransform: "uppercase" as const,
        color: theme.colors.textMuted,
        marginTop: 2,
      },
      content: {
        flex: 1,
      },
      contentContainer: {
        paddingHorizontal: theme.spacing.xl,
        paddingBottom: theme.spacing.xl,
      },
      chartContainer: {
        paddingTop: theme.spacing.sm,
      },
      historicalDataNotice: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: theme.spacing.sm,
        marginTop: theme.spacing.sm,
        padding: theme.spacing.sm,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.warning + "18",
      },
      historicalDataNoticeText: {
        flex: 1,
        color: theme.colors.warning,
        fontSize: theme.fontSize.xs,
        lineHeight: 18,
      },
      periodBanner: {
        flexDirection: "row" as const,
        justifyContent: "space-between" as const,
        alignItems: "center" as const,
        paddingTop: theme.spacing.md,
        marginTop: theme.spacing.sm,
        borderTopWidth: StyleSheet.hairlineWidth,
      },
      periodBannerLabel: {
        fontSize: theme.fontSize.xs,
        color: theme.colors.textMuted,
      },
      periodBannerValue: {
        fontSize: theme.fontSize.sm,
        fontWeight: "700" as const,
      },
      skeletonRow: {
        flexDirection: "row" as const,
        justifyContent: "space-between" as const,
        alignItems: "center" as const,
        paddingVertical: 14,
      },
      footerNote: {
        marginTop: theme.spacing.lg,
        fontSize: theme.fontSize.xs,
        color: theme.colors.textMuted,
        textAlign: "center" as const,
      },
    }),
    [theme],
  );

  return (
    <Modal
      visible={true}
      transparent={true}
      animationType="none"
      onRequestClose={animateClose}
    >
      <NotificationHost />
      <GestureHandlerRootView style={styles.gestureRoot}>
        <View style={styles.modalRoot}>
          <Reanimated.View
            style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}
          >
            <Pressable
              style={styles.backdrop}
              onPress={animateClose}
              accessibilityLabel="Zamknij okno modalne"
            />
          </Reanimated.View>

          <Reanimated.View style={[styles.sheet, sheetAnimatedStyle]}>
            <View
              style={[
                styles.header,
                { borderBottomColor: theme.colors.borderGlass },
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
                {/* Lewy skrót: polubienie */}
                <View style={styles.side}>
                  <Pressable
                    onPress={toggleFavorite}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isFavorite ? "Usuń z polubionych" : "Dodaj do polubionych"
                    }
                  >
                    <Animated.View style={{ transform: [{ scale: favScale }] }}>
                      <Ionicons
                        name={isFavorite ? "heart" : "heart-outline"}
                        size={22}
                        color={isFavorite ? "#FF3B30" : theme.colors.textMuted}
                      />
                    </Animated.View>
                  </Pressable>
                </View>

                <GestureDetector gesture={headerDragGesture}>
                  <View style={styles.center}>
                    <Text
                      accessibilityRole="header"
                      numberOfLines={1}
                      style={styles.headerTitle}
                    >
                      {instrument.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.headerSubtitle}>
                      {instrument.stock} · {instrument.exchange}
                    </Text>
                  </View>
                </GestureDetector>

                {/* Prawy skrót: zamknięcie */}
                <View style={[styles.side, styles.sideRight]}>
                  <Pressable
                    onPress={animateClose}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Zamknij"
                  >
                    <Ionicons
                      name="close"
                      size={22}
                      color={theme.colors.accent}
                    />
                  </Pressable>
                </View>
              </View>
            </View>

            <ScrollView
              style={styles.content}
              contentContainerStyle={styles.contentContainer}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.chartContainer}>
                <StockCandleChart
                  key={`${instrument.stock}-${initialRangeIndex ?? "default"}-${initialInterval ?? "default"}`}
                  stock={instrument.stock}
                  title={instrument.title}
                  currency={financialData?.currency ?? instrument.currency}
                  exchange={instrument.exchange}
                  variant="embedded"
                  initialRangeIndex={initialRangeIndex}
                  initialInterval={initialInterval}
                />
              </View>

              {financialData?.isHistorical && (
                <View style={styles.historicalDataNotice}>
                  <Ionicons
                    name="time-outline"
                    size={16}
                    color={theme.colors.warning}
                  />
                  <Text style={styles.historicalDataNoticeText}>
                    Nie udało się pobrać aktualnych danych. Wyświetlane wartości
                    są historyczne i mają charakter poglądowy.
                  </Text>
                </View>
              )}

              <Section label="Zwrot">
                <CategorySelector
                  options={RETURN_PERIODS}
                  value={selectedReturnPeriod}
                  onChange={setSelectedReturnPeriod}
                  accessibilityLabel="Okres zwrotu"
                />
                {periodReturn !== undefined && (
                  <View
                    style={[
                      styles.periodBanner,
                      { borderTopColor: theme.colors.borderGlass },
                    ]}
                  >
                    <Text style={styles.periodBannerLabel}>
                      Szacowany zwrot ({selectedReturnPeriod})
                    </Text>
                    <Text
                      style={[
                        styles.periodBannerValue,
                        {
                          color:
                            periodReturn >= 0
                              ? theme.colors.positive
                              : theme.colors.negative,
                        },
                      ]}
                    >
                      {periodReturn >= 0 ? "+" : ""}
                      {formatPercent(periodReturn)}
                    </Text>
                  </View>
                )}
              </Section>

              {loading && !financialData && (
                <Section label="Dane finansowe">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <View key={i} style={styles.skeletonRow}>
                      <Skeleton width="45%" height={16} />
                      <Skeleton width="30%" height={16} />
                    </View>
                  ))}
                </Section>
              )}

              {financialData && (
                <>
                  <Section label="Dane rynkowe">
                    <DataItem
                      label="Cena"
                      value={formatCurrency(
                        financialData.price,
                        financialData.currency,
                      )}
                    />
                    <DataItem
                      label="Zmiana"
                      value={
                        financialData.change >= 0
                          ? `+${formatCurrency(financialData.change, financialData.currency)}`
                          : formatCurrency(
                              financialData.change,
                              financialData.currency,
                            )
                      }
                    />
                    <DataItem
                      label="Zmiana %"
                      value={
                        financialData.changePercent >= 0
                          ? `+${formatPercent(financialData.changePercent)}`
                          : formatPercent(financialData.changePercent)
                      }
                    />
                    <DataItem
                      label="Wolumen"
                      value={formatNumber(financialData.volume)}
                    />
                    <DataItem
                      label="Wolumen średni 10d"
                      value={formatNumber(financialData.averageVolume)}
                      divider={false}
                    />
                  </Section>

                  <Section label="Wskaźniki wyceny">
                    <DataItem
                      label="P/E (trailing)"
                      value={
                        financialData.trailingPE
                          ? formatRatio(financialData.trailingPE)
                          : "-"
                      }
                    />
                    <DataItem
                      label="P/E (forward)"
                      value={
                        financialData.forwardPE
                          ? formatRatio(financialData.forwardPE)
                          : "-"
                      }
                    />
                    <DataItem
                      label="P/B"
                      value={
                        financialData.priceToBook
                          ? formatRatio(financialData.priceToBook)
                          : "-"
                      }
                    />
                    <DataItem
                      label="P/S"
                      value={
                        financialData.priceToSales
                          ? formatRatio(financialData.priceToSales)
                          : "-"
                      }
                    />
                    <DataItem
                      label="EV/EBITDA"
                      value={
                        financialData.enterpriseValueToEbitda
                          ? formatRatio(financialData.enterpriseValueToEbitda)
                          : "-"
                      }
                    />
                    <DataItem
                      label="P/FCF"
                      value={
                        financialData.priceToFreeCashFlow
                          ? formatRatio(financialData.priceToFreeCashFlow)
                          : "-"
                      }
                    />
                    <DataItem
                      label="Marża zysku"
                      value={
                        financialData.profitMargins
                          ? formatPercent(financialData.profitMargins)
                          : "-"
                      }
                      divider={false}
                    />
                  </Section>

                  <Section label="Dywidendy">
                    <DataItem
                      label="Stopa dywidendy"
                      value={formatPercent(financialData.dividendYield)}
                    />
                    <DataItem
                      label="Kwota dywidendy"
                      value={formatCurrency(
                        financialData.dividendRate,
                        financialData.currency,
                      )}
                    />
                    <DataItem
                      label="Data ex-dividenda"
                      value={formatDate(financialData.exDividendDate)}
                    />
                    <DataItem
                      label="Payout ratio"
                      value={formatPercent(financialData.payoutRatio)}
                    />
                    <DataItem
                      label="Średnia 5-letnia dywidenda"
                      value={formatPercent(
                        financialData.fiveYearAvgDividendYield,
                      )}
                      divider={false}
                    />
                  </Section>

                  <Section label="Wycena i akcje">
                    <DataItem
                      label="Kapitalizacja rynkowa"
                      value={formatCurrency(
                        financialData.marketCap,
                        financialData.currency,
                      )}
                    />
                    <DataItem
                      label="Liczba akcji"
                      value={formatNumber(financialData.sharesOutstanding)}
                    />
                    <DataItem
                      label="Wartość księgowa"
                      value={formatCurrency(
                        financialData.bookValue,
                        financialData.currency,
                      )}
                    />
                    <DataItem
                      label="Akcje w obiegu"
                      value={formatNumber(financialData.floatShares)}
                    />
                    <DataItem
                      label="Beta"
                      value={
                        financialData.beta
                          ? formatRatio(financialData.beta)
                          : "-"
                      }
                      divider={false}
                    />
                  </Section>

                  <Section label="Wyniki historyczne">
                    <DataItem
                      label="1 rok"
                      value={
                        financialData.performance1Y !== undefined
                          ? formatPercent(financialData.performance1Y)
                          : "-"
                      }
                    />
                    <DataItem
                      label="3 lata"
                      value={
                        financialData.performance3Y !== undefined
                          ? formatPercent(financialData.performance3Y)
                          : "-"
                      }
                    />
                    <DataItem
                      label="5 lat"
                      value={
                        financialData.performance5Y !== undefined
                          ? formatPercent(financialData.performance5Y)
                          : "-"
                      }
                    />
                    <DataItem
                      label="Rok bieżący (YTD)"
                      value={
                        financialData.performanceYTD !== undefined
                          ? formatPercent(financialData.performanceYTD)
                          : "-"
                      }
                    />
                    <DataItem
                      label="Średni zwrot 1 rok"
                      value={
                        financialData.oneYearAvgReturn
                          ? formatPercent(financialData.oneYearAvgReturn)
                          : "-"
                      }
                    />
                    <DataItem
                      label="Średni zwrot 3 lata"
                      value={
                        financialData.threeYearAvgReturn
                          ? formatPercent(financialData.threeYearAvgReturn)
                          : "-"
                      }
                    />
                    <DataItem
                      label="Średni zwrot 5 lat"
                      value={
                        financialData.fiveYearAvgReturn
                          ? formatPercent(financialData.fiveYearAvgReturn)
                          : "-"
                      }
                      divider={false}
                    />
                  </Section>

                  <Section label="Dane dodatkowe">
                    <DataItem
                      label="Wartość przedsiębiorstwa"
                      value={formatCurrency(
                        financialData.enterpriseValue,
                        financialData.currency,
                      )}
                    />
                    <DataItem
                      label="EV/Przychody"
                      value={
                        financialData.enterpriseValueToRevenue
                          ? formatRatio(financialData.enterpriseValueToRevenue)
                          : "-"
                      }
                    />
                    <DataItem
                      label="Akcje krótkoterminowe"
                      value={formatNumber(financialData.sharesShort)}
                    />
                    <DataItem
                      label="Stosunek krótkich akcji"
                      value={
                        financialData.shortRatio
                          ? formatRatio(financialData.shortRatio)
                          : "-"
                      }
                    />
                    <DataItem
                      label="% krótkich akcji"
                      value={
                        financialData.shortPercentOfFloat
                          ? formatPercent(financialData.shortPercentOfFloat)
                          : "-"
                      }
                      divider={!financialData.lastSplitFactor}
                    />
                    {financialData.lastSplitFactor && (
                      <DataItem
                        label="Ostatni split"
                        value={`${financialData.lastSplitFactor}x`}
                        subValue={formatDate(financialData.lastSplitDate)}
                        divider={false}
                      />
                    )}
                  </Section>
                </>
              )}

              <Text style={styles.footerNote}>
                Dane edukacyjne · mogą być opóźnione
              </Text>
            </ScrollView>
          </Reanimated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
