import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getInstrumentQuote,
  getStockQuoteDetails,
  StockFinancialData,
} from "../api/marketService";
import {
  InstrumentMarketCategory,
  MARKET_CATEGORY_LABELS,
  MARKET_INSTRUMENT_INFO,
} from "../instrumentCategories";
import { hapticLight } from "../haptics";
import { useLockScreenWhileActive } from "../interactionLock";
import { NotificationHost } from "../notifications";
import {
  addFavoriteAsset,
  getFavoriteAsset,
  updateFavoriteAsset,
} from "../database/database";
import { resolvePillarFromQuoteType } from "../portfolio/pillars";
import { usePortfolios } from "../portfolio/PortfolioProvider";
import { useInstrumentQuote } from "../quotes";
import type { TradeInstrument } from "../portfolio/types";
import { useTheme } from "../theme";
import { CategorySelector } from "./CategorySelector";
import type { ChartInterval } from "./ChartFullscreenModal";
import {
  InstrumentDetails,
  useInstrumentFinancialData,
} from "./InstrumentDetails";
import { StockCandleChart } from "./StockCandleChart";
import { TradePanel } from "./TradePanel";
import { getTreasuryBond } from "../bonds";

/**
 * Typy zakładek karty instrumentu.
 */
export type InstrumentCardTab = "instrument" | "market";

/**
 * Zakładki karty instrumentu z labelami i ikonami.
 * Kolejność decyduje o kolejności wyświetlania w interfejsie.
 */
const CARD_TABS = [
  { key: "instrument", label: "Instrument", icon: "swap-horizontal-outline" },
  { key: "market", label: "Dane rynkowe", icon: "stats-chart-outline" },
] as const;

/**
 * Skala ryzyka instrumentu: od niskiego (zielony) do bardzo wysokiego (czerwony).
 */
const RISK_LEVELS = [
  "Niski",
  "Umiarkowany",
  "Wysoki",
  "Bardzo wysoki",
] as const;
const RISK_COLORS = ["#10b981", "#f59e0b", "#f97316", "#ef4444"] as const;

/**
 * Typ instrumentu używany w karcie instrumentu
 */
interface InstrumentCardInstrument {
  stock: string;
  title: string;
  currency: string;
  symbol: string;
  exchange: string;
  financialData?: StockFinancialData;
  marketCategory?: InstrumentMarketCategory;
  quoteType?: string;
}

interface InstrumentCardProps {
  instrument: InstrumentCardInstrument;
  financialData?: StockFinancialData;
  onClose: () => void;
  initialRangeIndex?: number;
  initialInterval?: ChartInterval;
}

/**
 * Komponent karty instrumentu: wyświetla wykres, moduł kupna/sprzedaży i informacje o instrumencie.
 * @param instrument Instrument do wyświetlenia
 * @param financialData Dane finansowe instrumentu (opcjonalne)
 * @param onClose Funkcja wywoływana przy zamknięciu karty
 * @param initialRangeIndex Początkowy indeks zakresu wykresu (opcjonalny)
 * @param initialInterval Początkowy interwał wykresu (opcjonalny)
 */
export function InstrumentCard({
  instrument,
  financialData: propFinancialData,
  onClose,
  initialRangeIndex,
  initialInterval,
}: InstrumentCardProps) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { activePortfolio } = usePortfolios();
  const { activeAccount } = theme;

  // Blokuje gesty ekranu pod spodem
  useLockScreenWhileActive(true);

  const [activeTab, setActiveTab] = useState<InstrumentCardTab>("instrument");
  const [financialRefreshKey, setFinancialRefreshKey] = useState(0);
  const [isMarketOpen, setIsMarketOpen] = useState(false);
  const [isFavoriteState, setIsFavoriteState] = useState(false);

  const activeSymbol = instrument.stock || instrument.symbol;
  const activeName = instrument.title;
  const activeExchange = instrument.exchange;
  const activeCurrency = instrument.currency;
  const hasInstrument = Boolean(activeSymbol);

  const quotePillar = resolvePillarFromQuoteType(
    instrument.quoteType,
    activeSymbol,
    activeExchange,
  );
  const marketCategory = instrument.marketCategory ?? quotePillar;
  const pillarKey = marketCategory;

  const attachedFinancialData = propFinancialData ?? instrument.financialData;

  const instrumentRef = useMemo(
    () => ({
      stock: activeSymbol,
      exchange: activeExchange,
      currency: activeCurrency,
      financialData: attachedFinancialData,
    }),
    [activeSymbol, activeExchange, activeCurrency, attachedFinancialData],
  );

  const { financialData, loading } = useInstrumentFinancialData(
    instrumentRef,
    attachedFinancialData,
    financialRefreshKey,
  );

  useEffect(() => {
    let active = true;

    getInstrumentQuote(activeSymbol, activeExchange).then((quote) => {
      if (active) setIsMarketOpen(quote?.isOpen ?? false);
    });

    return () => {
      active = false;
    };
  }, [activeExchange, activeSymbol]);

  const liveQuote = useInstrumentQuote(activeSymbol, activeExchange);

  useEffect(() => {
    if (!activeSymbol) return;
    void getStockQuoteDetails(activeSymbol, activeExchange);
  }, [activeExchange, activeSymbol]);

  const currentPrice =
    liveQuote && liveQuote.price > 0 ? liveQuote.price : (financialData?.price ?? 0);
  const currentCurrency = liveQuote?.currency ?? activeCurrency;
  const currentChangePercent =
    liveQuote?.changePercent ?? financialData?.changePercent ?? 0;

  const tradeInstrument = useMemo<TradeInstrument>(
    () => ({
      symbol: activeSymbol,
      name: activeName,
      exchange: activeExchange,
      currency: currentCurrency,
      price: currentPrice,
      changePercent: currentChangePercent,
      isMarketOpen,
      categoryLabel: `${MARKET_CATEGORY_LABELS[marketCategory]} · ${activeExchange}`,
      pillarKey,
      quoteType: instrument.quoteType,
      marketOpenTimeInfo: "Rynek jest obecnie zamknięty.",
    }),
    [
      activeExchange,
      activeName,
      activeSymbol,
      currentChangePercent,
      currentCurrency,
      currentPrice,
      instrument.quoteType,
      isMarketOpen,
      marketCategory,
      pillarKey,
    ],
  );

  const ownedQuantity = useMemo(() => {
    const symbol = activeSymbol.toUpperCase();
    const alias = symbol.endsWith("-USD") ? symbol.slice(0, -4) : null;
    return (
      activePortfolio?.categories
        .flatMap((category) => category.items)
        .filter(
          (item) =>
            item.symbol.toUpperCase() === symbol ||
            (alias !== null && item.symbol.toUpperCase() === alias),
        )
        .reduce((sum, item) => sum + item.ownedQuantity, 0) ?? 0
    );
  }, [activePortfolio, activeSymbol]);

  const isFavorite = Boolean(activeAccount && activeSymbol && isFavoriteState);

  useEffect(() => {
    let active = true;

    if (!activeAccount || !activeSymbol) {
      return () => {
        active = false;
      };
    }

    void getFavoriteAsset(activeAccount.id, activeSymbol)
      .then((asset) => {
        if (active) setIsFavoriteState(asset?.favorite === 1);
      })
      .catch((error) => {
        console.error("Nie udało się odczytać statusu ulubionego aktywa:", error);
        if (active) setIsFavoriteState(false);
      });

    return () => {
      active = false;
    };
  }, [activeAccount, activeSymbol]);

  const toggleFavorite = async () => {
    if (!activeAccount || !activeSymbol) return;

    hapticLight();

    try {
      const asset = await getFavoriteAsset(activeAccount.id, activeSymbol);

      if (asset) {
        await updateFavoriteAsset(activeAccount.id, activeSymbol);
        setIsFavoriteState((current) => !current);
      } else {
        await addFavoriteAsset(activeAccount.id, activeSymbol, 1);
        setIsFavoriteState(true);
      }
    } catch (error) {
      console.error("Nie udało się zmienić statusu ulubionego aktywa:", error);
    }
  };

  /**
   * Tworzy obiekt z informacjami o instrumencie do wyświetlenia w karcie.
   */
  const activeBond = getTreasuryBond(activeSymbol);
  const instrumentInfo = {
    name: activeName,
    symbol: activeSymbol,
    exchange: activeExchange,
    categoryLabel: MARKET_CATEGORY_LABELS[marketCategory].toUpperCase(),
    description:
      activeBond?.description ??
      MARKET_INSTRUMENT_INFO[marketCategory].description,
    riskLevel: MARKET_INSTRUMENT_INFO[marketCategory].riskLevel,
    assetClassInfo: MARKET_INSTRUMENT_INFO[marketCategory].assetClassInfo,
  };

  // Pozycja instrumentu na skali ryzyka
  const riskIndex = Math.max(
    0,
    RISK_LEVELS.indexOf(
      instrumentInfo.riskLevel as (typeof RISK_LEVELS)[number],
    ),
  );
  const riskColor = RISK_COLORS[riskIndex] ?? RISK_COLORS[0];
  const riskPercent = (riskIndex / (RISK_LEVELS.length - 1)) * 100;

  /**
   * Wyświetla alert o zamkniętym rynku i oczekującym zleceniu.
   * Zapisuje dane zlecenia w stanie komponentu i ustawia widoczność modala.
   * @param inst Instrument
   * @param orderType Typ zlecenia
   * @param quantity Ilość (liczba niekoniecznie całkowita)
   * @param total Łączna wartość zlecenia w walucie instrumentu
   */
  // Animacja wysuwanej karty od dołu
  const translateY = useSharedValue(windowHeight);
  const dragStart = useSharedValue(0);
  const closeThreshold = Math.max(windowHeight * 0.12, 96);

  const animateClose = useCallback(() => {
    translateY.value = withTiming(
      windowHeight,
      { duration: 220, easing: Easing.out(Easing.cubic) },
      (finished) => {
        "worklet";
        if (finished) {
          runOnJS(onClose)();
        }
      },
    );
  }, [onClose, translateY, windowHeight]);

  useEffect(() => {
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
                if (finished) {
                  runOnJS(onClose)();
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
    [closeThreshold, onClose, translateY, dragStart, windowHeight],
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

  const contentBottom = 40 + bottom;

  return (
    <>
      <Modal
        visible
        transparent
        animationType="none"
        statusBarTranslucent
        presentationStyle="overFullScreen"
        navigationBarTranslucent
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

            <Reanimated.View
              style={[
                styles.sheet,
                { backgroundColor: theme.colors.background },
                sheetAnimatedStyle,
              ]}
            >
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
                  <View style={styles.side}>
                    <Pressable
                      onPress={toggleFavorite}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isFavorite
                          ? "Usuń z polubionych"
                          : "Dodaj do polubionych"
                      }
                    >
                      <Ionicons
                        name={isFavorite ? "heart" : "heart-outline"}
                        size={22}
                        color={isFavorite ? "#FF3B30" : theme.colors.textMuted}
                      />
                    </Pressable>
                  </View>

                  <GestureDetector gesture={headerDragGesture}>
                    <View style={styles.center}>
                      <Text
                        accessibilityRole="header"
                        numberOfLines={1}
                        style={[
                          styles.headerTitle,
                          { color: theme.colors.text },
                        ]}
                      >
                        {activeName}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.headerSubtitle,
                          { color: theme.colors.textMuted },
                        ]}
                      >
                        {activeSymbol} · {activeExchange}
                      </Text>
                    </View>
                  </GestureDetector>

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

              <View
                style={[
                  styles.tabsBar,
                  { borderBottomColor: theme.colors.borderGlass },
                ]}
              >
                <CategorySelector
                  options={CARD_TABS}
                  value={activeTab}
                  onChange={(tab) => {
                    if (tab === "market" && activeTab !== "market") {
                      setFinancialRefreshKey((key) => key + 1);
                    }
                    setActiveTab(tab);
                  }}
                  accessibilityLabel="Sekcja instrumentu"
                />
              </View>

              {activeTab === "instrument" ? (
                <ScrollView
                  key="instrument"
                  style={styles.content}
                  contentContainerStyle={[
                    styles.contentContainer,
                    { paddingBottom: contentBottom },
                  ]}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {hasInstrument ? (
                    <>
                      {!activeBond && (
                        <View style={styles.chartContainer}>
                          <StockCandleChart
                            key={`${activeSymbol}-${initialRangeIndex ?? "default"}-${initialInterval ?? "default"}`}
                            stock={activeSymbol}
                            title={activeName}
                            currency={activeCurrency}
                            exchange={activeExchange}
                            variant="embedded"
                            initialRangeIndex={initialRangeIndex}
                            initialInterval={initialInterval}
                          />
                        </View>
                      )}

                      <TradePanel
                        key={activeSymbol}
                        instrument={tradeInstrument}
                        ownedQuantity={ownedQuantity}
                      />

                      {/* Informacje o instrumencie */}
                      <View style={styles.assetInfoSection}>
                        <Text
                          style={[
                            styles.assetInfoTitle,
                            { color: theme.colors.text },
                          ]}
                        >
                          {instrumentInfo.name}
                        </Text>
                        <Text
                          style={[
                            styles.assetInfoMeta,
                            { color: theme.colors.textMuted },
                          ]}
                        >
                          {instrumentInfo.symbol} · {instrumentInfo.exchange} ·{" "}
                          {instrumentInfo.categoryLabel}
                        </Text>

                        <Text
                          style={[
                            styles.assetInfoDescription,
                            { color: theme.colors.textMuted },
                          ]}
                        >
                          {instrumentInfo.description}
                        </Text>

                        {/* Wskaźnik ryzyka: termometr z trójkątem na skali */}
                        <View
                          style={[
                            styles.riskCard,
                            {
                              borderColor: theme.colors.border,
                              backgroundColor:
                                theme.mode === "dark"
                                  ? "rgba(255,255,255,0.04)"
                                  : "rgba(0,0,0,0.03)",
                            },
                          ]}
                        >
                          <View style={styles.riskHeader}>
                            <Text
                              style={[
                                styles.riskLabel,
                                { color: theme.colors.textMuted },
                              ]}
                            >
                              POZIOM RYZYKA
                            </Text>
                            <Text
                              style={[styles.riskValue, { color: riskColor }]}
                            >
                              {instrumentInfo.riskLevel}
                            </Text>
                          </View>

                          <View style={styles.riskMeter}>
                            <View
                              style={[
                                styles.riskMarker,
                                { left: `${riskPercent}%` },
                              ]}
                            >
                              <Ionicons
                                name="caret-down"
                                size={16}
                                color={riskColor}
                              />
                            </View>
                            <View style={styles.riskBar}>
                              {RISK_COLORS.map((color) => (
                                <View
                                  key={color}
                                  style={[
                                    styles.riskSegment,
                                    { backgroundColor: color },
                                  ]}
                                />
                              ))}
                            </View>
                          </View>

                          <View style={styles.riskScale}>
                            {RISK_LEVELS.map((level, index) => (
                              <Text
                                key={level}
                                style={[
                                  styles.riskScaleLabel,
                                  {
                                    color:
                                      index === riskIndex
                                        ? riskColor
                                        : theme.colors.textMuted,
                                    fontWeight:
                                      index === riskIndex ? "700" : "400",
                                  },
                                ]}
                              >
                                {level}
                              </Text>
                            ))}
                          </View>
                        </View>

                        <Text
                          style={[
                            styles.assetInfoFootnote,
                            { color: theme.colors.textMuted },
                          ]}
                        >
                          {instrumentInfo.assetClassInfo}
                        </Text>
                      </View>
                    </>
                  ) : (
                    <View style={styles.emptyState}>
                      <Ionicons
                        name="albums-outline"
                        size={28}
                        color={theme.colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.emptyStateText,
                          { color: theme.colors.textMuted },
                        ]}
                      >
                        Brak instrumentów w tej kategorii.
                      </Text>
                    </View>
                  )}
                </ScrollView>
              ) : (
                <ScrollView
                  key="market"
                  style={styles.content}
                  contentContainerStyle={[
                    styles.contentContainer,
                    { paddingBottom: contentBottom },
                  ]}
                  showsVerticalScrollIndicator={false}
                >
                  {hasInstrument ? (
                    <InstrumentDetails
                      financialData={financialData}
                      loading={loading}
                      category={marketCategory}
                    />
                  ) : (
                    <View style={styles.emptyState}>
                      <Ionicons
                        name="albums-outline"
                        size={28}
                        color={theme.colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.emptyStateText,
                          { color: theme.colors.textMuted },
                        ]}
                      >
                        Brak instrumentów w tej kategorii.
                      </Text>
                    </View>
                  )}
                </ScrollView>
              )}
            </Reanimated.View>
          </View>
        </GestureHandlerRootView>
      </Modal>

    </>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  sheet: {
    height: "91%",
    maxHeight: "91%",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.12)",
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
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  side: {
    width: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 20,
  },
  sideRight: {
    justifyContent: "flex-end",
    paddingLeft: 0,
    paddingRight: 20,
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
  tabsBar: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  chartContainer: {
    paddingTop: 10,
  },
  assetInfoSection: {
    marginTop: 38,
    gap: 8,
  },
  assetInfoTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  assetInfoMeta: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  assetInfoDescription: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  riskCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginTop: 8,
    gap: 10,
  },
  riskHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  riskLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  riskValue: {
    fontSize: 12,
    fontWeight: "700",
  },
  riskMeter: {
    height: 20,
    justifyContent: "center",
  },
  riskMarker: {
    position: "absolute",
    top: -2,
    marginLeft: -8,
  },
  riskBar: {
    flexDirection: "row",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  riskSegment: {
    flex: 1,
  },
  riskScale: {
    flexDirection: "row",
  },
  riskScaleLabel: {
    flex: 1,
    fontSize: 9,
  },
  assetInfoFootnote: {
    fontSize: 11,
    lineHeight: 16,
  },
  emptyState: {
    marginTop: 24,
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  emptyStateText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
});
