/**
 * Panel kupna i sprzedaży instrumentu: ilość lub kwota, dźwignia, podgląd
 * kosztów, potwierdzenie i złożenie zlecenia (od razu lub na otwarcie sesji).
 *
 * @module src/components/TradePanel
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Reanimated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  BOND_CURRENCY,
  formatBondDate,
  formatBondDecimal,
  getBondEarlyRedemptionFeeLabel,
  getBondEarlyRedemptionWarning,
  getBondMaturityUnitValue,
  getBondRedemptionDate,
  getTreasuryBond,
} from "../bonds";
import {
  convertCurrency,
  currencySymbol,
  formatAmountInput,
  FX_FEE_PERCENT,
  parseAmountInput,
  roundMoney,
} from "../currency";
import {
  createCategory,
  estimateSaleSettlement,
  getPositions,
  type Position,
} from "../database/database";
import {
  createOrder,
  executeOrder,
  type OrderExecutionResult,
} from "../database/orders";
import { useDisplayCurrency } from "../displayCurrency";
import {
  hapticLight,
  hapticRigid,
  hapticSelection,
} from "../haptics";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";
import { NotificationHost } from "../notifications";
import { getPillarOption, type PortfolioPillarKey } from "../portfolio/pillars";
import { usePortfolios } from "../portfolio/PortfolioProvider";
import type { TradeInstrument } from "../portfolio/types";
import {
  getAssetSpreadPercent,
  getEffectiveUnitPrice,
  isFxMismatch,
} from "../pricing";
import { useInstrumentQuote } from "../quotes";
import { useTheme } from "../theme";
import { DEFAULT_LEVERAGE, getMaxLeverage } from "../trading/leverage";
import { getLiquidationPrice } from "../trading/liquidation";
import { reconcileSelectedSalePosition } from "../trading/positionSelection";
import {
  calculateFinancingCost,
  getFinancingRate,
} from "../trading/financing";
import {
  formatMarketDateTime,
  getMarketSchedule,
  isMarketOpenAt,
  isScheduleAuthoritative,
  resolveNextMarketOpen,
} from "../trading/marketHours";
import { useLayoutMode } from "../useLayoutMode";
import { useWebDialog } from "./web/WebDialog";
import {
  useWebDialogBackdropColor,
  useWebDialogCardColors,
  useWebSecondaryButtonColors,
  webDialogStyles,
} from "./web/webDialogStyles";

/** Właściwości {@link TradePanel}. */
interface TradePanelProps {
  /** Instrument, którym handlujemy. */
  instrument: TradeInstrument;
  /** Posiadana ilość (limit sprzedaży). */
  ownedQuantity: number;
}

/** Czy użytkownik wpisuje liczbę jednostek, czy kwotę. */
type InputMode = "quantity" | "amount";
/** Strona zlecenia. */
type OrderType = "BUY" | "SELL";

/** Zlecenie przygotowane do potwierdzenia. */
interface OrderDraft {
  type: OrderType;
  quantity: number;
  /** Cena w walucie instrumentu. */
  nativePrice: number;
  /** Cena jednostkowa w walucie portfela po spreadzie i opłacie za przewalutowanie. */
  unitPrice: number;
  /** Wartość zlecenia w walucie portfela. */
  total: number;
  /** Kurs przeliczenia waluty instrumentu na walutę portfela. */
  fxRate: number;
  pillarKey: PortfolioPillarKey;
  leverage: number;
  /** Kategoria portfela, do której trafi pozycja. */
  categoryId?: number;
  /** Szacowany podatek od zysku (tylko sprzedaż). */
  tax?: number;
  positionId?: number;
  position?: Position;
  walletCredit?: number;
  accountCredit?: number;
}

/**
 * Panel transakcji instrumentu, z wyborem konkretnej partii dla pozycji
 * z dźwignią.
 *
 * @param props Właściwości panelu.
 */
export function TradePanel({ instrument, ownedQuantity }: TradePanelProps) {
  const { colors, mode, rates } = useTheme();
  const display = useDisplayCurrency();
  const sideBySide = useLayoutMode().isDesktop;
  const isWeb = useWebDialog();
  const webCard = useWebDialogCardColors();
  const webBackdrop = useWebDialogBackdropColor();
  const webSecondary = useWebSecondaryButtonColors();
  const { activePortfolio, reload } = usePortfolios();

  const isCrypto = instrument.pillarKey === "crypto";
  const maxLeverage = getMaxLeverage(instrument.pillarKey);
  const canUseLeverage = maxLeverage > 1;
  const requiresPositionSelection = canUseLeverage;
  const instrumentKey = `${instrument.symbol}:${instrument.exchange}`;
  const [leverageSelection, setLeverageSelection] = useState({
    key: instrumentKey,
    value: DEFAULT_LEVERAGE,
  });
  const leverage =
    leverageSelection.key === instrumentKey
      ? leverageSelection.value
      : DEFAULT_LEVERAGE;
  const setLeverage = (value: number) =>
    setLeverageSelection({ key: instrumentKey, value });
  const isLeveraged = leverage > 1;
  const leverageOptions = [1, 2, 5, 10].filter((value) => value <= maxLeverage);
  if (!leverageOptions.includes(maxLeverage)) {
    leverageOptions.push(maxLeverage);
  }
  const [inputMode, setInputMode] = useState<InputMode>("quantity");
  const [quantityStr, setQuantityStr] = useState("1");
  const [amountStr, setAmountStr] = useState("");
  const [orderDraft, setOrderDraft] = useState<OrderDraft | null>(null);
  const [tradeModal, setTradeModal] = useState<
    "missing-pillar" | "confirmation" | "position-picker" | null
  >(null);
  const [salePositions, setSalePositions] = useState<Position[]>([]);
  const [selectedSalePosition, setSelectedSalePosition] =
    useState<Position | null>(null);
  const [busy, setBusy] = useState(false);
  const [toleranceStr, setToleranceStr] = useState("2");
  const [marketNow, setMarketNow] = useState(Date.now);

  useEffect(() => {
    const interval = setInterval(() => setMarketNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const modeRotation = useSharedValue(0);
  const modeRotationStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${modeRotation.value}deg` }],
  }));

  const parseNumber = (value: string) =>
    parseFloat(value.replace(",", ".")) || 0;

  const portfolioCurrency = activePortfolio?.currency ?? "PLN";
  const activeCategoryId = activePortfolio?.categories.find(
    (category) => category.kind === instrument.pillarKey,
  )?.categoryId;
  const activeSelectedSalePosition =
    selectedSalePosition &&
    selectedSalePosition.category_id === activeCategoryId &&
    selectedSalePosition.symbol.toUpperCase() === instrument.symbol.toUpperCase()
      ? selectedSalePosition
      : null;
  const liveQuote = useInstrumentQuote(instrument.symbol, instrument.exchange);
  const effectiveInstrumentPrice =
    liveQuote && liveQuote.price > 0 ? liveQuote.price : instrument.price;
  const instrumentCurrency = liveQuote?.currency ?? instrument.currency;
  const bond = getTreasuryBond(instrument.symbol);
  const isBond = bond !== null;
  const spreadPercent = isBond ? 0 : getAssetSpreadPercent(instrumentCurrency);
  const fxFeePercent = isBond ? 0 : FX_FEE_PERCENT;
  const mismatch = isFxMismatch(instrumentCurrency, portfolioCurrency);
  const bondRedemptionDate = bond
    ? getBondRedemptionDate(bond, marketNow)
    : null;
  const fxRate = convertCurrency(
    1,
    instrumentCurrency,
    portfolioCurrency,
    rates,
  );
  const buyUnitPrice = getEffectiveUnitPrice(
    effectiveInstrumentPrice,
    instrumentCurrency,
    portfolioCurrency,
    rates,
    "BUY",
    instrument.symbol,
    instrument.exchange,
  );
  const sellUnitPrice = getEffectiveUnitPrice(
    effectiveInstrumentPrice,
    instrumentCurrency,
    portfolioCurrency,
    rates,
    "SELL",
    instrument.symbol,
    instrument.exchange,
  );
  const parsedAmount = parseAmountInput(amountStr);
  const sellAvailableQuantity =
    requiresPositionSelection && activeSelectedSalePosition
      ? activeSelectedSalePosition.remaining_quantity
      : ownedQuantity;
  const amountDerivedQuantity =
    buyUnitPrice > 0
      ? Math.floor(((parsedAmount * leverage) / buyUnitPrice) * 100) / 100
      : 0;
  const sellAmountDerivedQuantity =
    sellUnitPrice > 0
      ? Math.floor((parsedAmount / sellUnitPrice) * 100) / 100
      : 0;
  const parsedQuantity =
    inputMode === "amount" ? amountDerivedQuantity : parseNumber(quantityStr);
  const sellQuantity =
    inputMode === "amount"
      ? sellAmountDerivedQuantity
      : parseNumber(quantityStr);
  const buyTotal = parsedQuantity * buyUnitPrice;
  const sellTotal = sellQuantity * sellUnitPrice;
  const buyMargin = buyTotal / leverage;
  const cashBalance = activePortfolio?.cashBalance ?? 0;
  const normalizedSymbol = instrument.symbol.toUpperCase();
  const symbolAlias = normalizedSymbol.endsWith("-USD")
    ? normalizedSymbol.slice(0, -4)
    : null;
  const heldAsset = activePortfolio?.categories
    .flatMap((category) => category.items)
    .find((item) => {
      const itemSymbol = item.symbol.toUpperCase();
      return (
        itemSymbol === normalizedSymbol ||
        (symbolAlias !== null && itemSymbol === symbolAlias)
      );
    });
  const marketSchedule = getMarketSchedule(
    instrument.exchange,
    instrument.symbol,
    instrument.quoteType,
  );
  const marketOpenNow = isScheduleAuthoritative(marketSchedule)
    ? isMarketOpenAt(marketNow, marketSchedule)
    : instrument.isMarketOpen || isMarketOpenAt(marketNow, marketSchedule);
  const scheduledAt = marketOpenNow
    ? marketNow
    : resolveNextMarketOpen(marketNow, marketSchedule);
  const executionLabel = marketOpenNow
    ? "natychmiast"
    : formatMarketDateTime(
        scheduledAt,
        instrument.exchange,
        instrument.symbol,
        instrument.quoteType,
      );
  const toleranceValue = Math.min(
    20,
    Math.max(0.1, parseFloat(toleranceStr.replace(",", ".")) || 0),
  );
  // CFD, krypto i obligacje nie mają widełek cenowych
  const isZeroToleranceAsset =
    isBond ||
    instrument.pillarKey === "cfd" ||
    instrument.pillarKey === "crypto";
  const isInstantTrade = isZeroToleranceAsset && marketOpenNow;
  const effectiveTolerance = isZeroToleranceAsset ? 0 : toleranceValue;
  const buyReserveFactor =
    isInstantTrade || marketOpenNow ? 1 : 1 + effectiveTolerance / 100;
  const buyRequiredCash = buyMargin * buyReserveFactor;
  const hasEnoughCash =
    effectiveInstrumentPrice > 0 &&
    parsedQuantity > 0 &&
    buyRequiredCash <= cashBalance + 0.000001;
  const hasEnoughUnits =
    effectiveInstrumentPrice > 0 &&
    sellAvailableQuantity >= sellQuantity &&
    sellQuantity > 0 &&
    ownedQuantity > 0;
  const orderDraftTotal = orderDraft?.total ?? 0;
  const orderDraftQuantity = orderDraft?.quantity ?? 0;
  const orderDraftAssetValue = orderDraft
    ? orderDraft.quantity * orderDraft.nativePrice * orderDraft.fxRate
    : 0;
  const heldAssetValue =
    heldAsset && heldAsset.ownedQuantity > 0
      ? convertCurrency(
          heldAsset.totalValue,
          heldAsset.currency,
          portfolioCurrency,
          rates,
        )
      : 0;
  const heldLeverage = heldAsset?.leverage ?? 1;
  const estimatePositionCredit = (
    position: Position,
    quantity: number,
    unitSellPrice: number,
  ) => {
    const positionLeverage = position.leverage > 0 ? position.leverage : 1;
    const positionBuyPrice =
      position.buy_price_wallet && position.buy_price_wallet > 0
        ? position.buy_price_wallet
        : position.buy_price * fxRate;
    const notional = positionBuyPrice * quantity;
    const margin = notional / positionLeverage;
    const financingCost = calculateFinancingCost(
      Math.max(0, notional - margin),
      getFinancingRate(instrument.pillarKey),
      position.opened_at,
      marketNow,
    );
    const profit =
      (unitSellPrice - positionBuyPrice) * quantity - financingCost;
    return Math.max(0, margin + profit);
  };
  const orderDraftSellCredit =
    orderDraft?.position
      ? estimatePositionCredit(
          orderDraft.position,
          orderDraft.quantity,
          orderDraft.unitPrice,
        )
      : heldAsset && heldAsset.ownedQuantity > 0 && orderDraft
        ? (heldAssetValue * orderDraft.quantity) / heldAsset.ownedQuantity
        : orderDraftTotal;
  const sellCredit =
    activeSelectedSalePosition && sellQuantity > 0
      ? estimatePositionCredit(
          activeSelectedSalePosition,
          sellQuantity,
          sellUnitPrice,
        )
      : heldAsset && heldAsset.ownedQuantity > 0 && sellQuantity > 0
      ? heldLeverage > 1
        ? (heldAssetValue * sellQuantity) / heldAsset.ownedQuantity
        : sellQuantity * sellUnitPrice
      : sellQuantity * sellUnitPrice;
  const draftLeverage = orderDraft?.leverage ?? leverage;
  const draftIsLeveraged = draftLeverage > 1;
  const orderDraftCharge =
    orderDraft?.type === "BUY"
      ? (orderDraftTotal / draftLeverage) *
        (isInstantTrade || marketOpenNow ? 1 : 1 + effectiveTolerance / 100)
      : orderDraft?.position
        ? (orderDraft.walletCredit ?? orderDraftSellCredit)
        : (orderDraft?.walletCredit ?? orderDraftTotal);

  const orderDraftChargeLabel =
    orderDraft?.type !== "BUY"
      ? "WPŁYW"
      : isZeroToleranceAsset
        ? isInstantTrade
          ? "OBCIĄŻENIE"
          : "REZERWACJA"
        : marketOpenNow
          ? "OBCIĄŻENIE"
          : "REZERWACJA (Z WIDEŁKAMI)";

  const formatNumber = (num: number, maxDecimals = 2) =>
    num.toLocaleString("pl-PL", {
      minimumFractionDigits: 2,
      maximumFractionDigits: maxDecimals,
    });

  const formatDisplayMoney = (num: number, sourceCurrency: string) =>
    `${formatNumber(display.convertForDisplay(num, sourceCurrency))} ${display.displaySymbol(sourceCurrency)}`;

  const formatNativeMoney = (num: number, currency: string) =>
    `${formatNumber(num)} ${currencySymbol(currency)}`;

  const handleStepQuantity = (delta: number) => {
    hapticSelection();
    if (inputMode === "amount") {
      const next = Math.max(0, parsedAmount + delta * 100);
      setAmountStr(formatAmountInput(next.toFixed(2)));
      return;
    }
    const step = isCrypto ? (delta > 0 ? 0.05 : -0.05) : delta;
    const nextVal = Math.max(0, parsedQuantity + step);
    setQuantityStr(
      isCrypto ? nextVal.toFixed(2) : Math.round(nextVal).toString(),
    );
  };

  const handleToggleInputMode = () => {
    hapticLight();
    modeRotation.value = withTiming(modeRotation.value + 180, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });

    if (inputMode === "quantity") {
      setAmountStr(
        formatAmountInput(
          ((parsedQuantity * buyUnitPrice) / leverage).toFixed(2),
        ),
      );
      setInputMode("amount");
    } else {
      setQuantityStr(parsedQuantity.toFixed(2));
      setInputMode("quantity");
    }
  };

  const handleSetMaxForBuy = () => {
    if (buyUnitPrice <= 0) return;
    hapticLight();
    const maxBudget = cashBalance / buyReserveFactor;

    if (inputMode === "amount") {
      setAmountStr(formatAmountInput(maxBudget.toFixed(2)));
      return;
    }

    const maxQty = (maxBudget * leverage) / buyUnitPrice;
    setQuantityStr(
      isCrypto
        ? (Math.floor(maxQty * 100) / 100).toFixed(2)
        : Math.floor(maxQty).toString(),
    );
  };

  const handleSetMaxForSell = () => {
    hapticLight();
    if (inputMode === "amount") {
      setAmountStr(
        formatAmountInput((sellAvailableQuantity * sellUnitPrice).toFixed(2)),
      );
      return;
    }
    setQuantityStr(
      isCrypto
        ? sellAvailableQuantity.toFixed(3)
        : sellAvailableQuantity.toString(),
    );
  };

  const openConfirmation = (draft: OrderDraft) => {
    setOrderDraft(draft);
    setTradeModal("confirmation");
  };

  const closeTradeModal = () => {
    setTradeModal(null);
  };

  const handleExecuteBuy = () => {
    if (!activePortfolio) {
      notify({
        variant: "warning",
        title: "Brak portfela",
        category: NOTIFICATION_GROUPS.transactions,
        message: "Najpierw utwórz portfel, aby kupować instrumenty.",
      });
      return;
    }

    if (effectiveInstrumentPrice <= 0 || buyUnitPrice <= 0) {
      notify({
        variant: "error",
        title: "Brak aktualnego kursu",
        category: NOTIFICATION_GROUPS.transactions,
        message: "Nie można potwierdzić transakcji bez ważnego kursu.",
      });
      return;
    }

    if (parsedQuantity <= 0 || !hasEnoughCash) {
      notify({
        variant: "warning",
        title: "Brak środków",
        category: NOTIFICATION_GROUPS.transactions,
        message: "Nie posiadasz wystarczających środków na zakup tej ilości.",
      });
      return;
    }

    const draft: OrderDraft = {
      type: "BUY",
      quantity: parsedQuantity,
      nativePrice: effectiveInstrumentPrice,
      unitPrice: buyUnitPrice,
      total: buyTotal,
      fxRate,
      pillarKey: instrument.pillarKey,
      leverage,
    };

    const existing = activePortfolio.categories.find(
      (category) => category.kind === instrument.pillarKey,
    );

    if (existing) {
      openConfirmation({ ...draft, categoryId: existing.categoryId });
      return;
    }

    setOrderDraft(draft);
    setTradeModal("missing-pillar");
  };

  const fetchSellPositions = async (): Promise<Position[] | null> => {
    if (!activePortfolio) return null;
    try {
      return (await getPositions(activePortfolio.walletId)).filter(
        (position) =>
          position.category_id === activeCategoryId &&
          position.symbol.toUpperCase() === instrument.symbol.toUpperCase() &&
          position.remaining_quantity > 0,
      );
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się pobrać pozycji",
        category: NOTIFICATION_GROUPS.transactions,
        message:
          error instanceof Error ? error.message : "Spróbuj ponownie później.",
      });
      return null;
    }
  };

  const refreshSalePositionSelection = async () => {
    const positions = await fetchSellPositions();
    if (!positions) return;

    setSalePositions(positions);
    setSelectedSalePosition((selected) =>
      reconcileSelectedSalePosition(selected, positions),
    );
  };

  const handleOpenPositionPicker = async () => {
    if (!activePortfolio) return;
    setBusy(true);
    try {
      const positions = await fetchSellPositions();
      if (!positions) return;
      if (positions.length === 0) {
        notify({
          variant: "warning",
          title: "Brak otwartych pozycji",
          category: NOTIFICATION_GROUPS.transactions,
          message: `Nie znaleziono otwartej pozycji ${instrument.symbol}.`,
        });
        return;
      }
      setSalePositions(positions);
      if (positions.length === 1) {
        setSelectedSalePosition(positions[0]);
        return;
      }
      setTradeModal("position-picker");
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteSell = async () => {
    if (!activePortfolio) {
      notify({
        variant: "warning",
        title: "Brak portfela",
        category: NOTIFICATION_GROUPS.transactions,
        message: "Najpierw utwórz portfel, aby sprzedawać instrumenty.",
      });
      return;
    }

    if (effectiveInstrumentPrice <= 0 || sellUnitPrice <= 0) {
      notify({
        variant: "error",
        title: "Brak aktualnego kursu",
        category: NOTIFICATION_GROUPS.transactions,
        message: "Nie można potwierdzić transakcji bez ważnego kursu.",
      });
      return;
    }

    if (!hasEnoughUnits) {
      notify({
        variant: "warning",
        title: "Brak jednostek",
        category: NOTIFICATION_GROUPS.transactions,
        message: "Nie posiadasz wystarczającej liczby jednostek do sprzedaży.",
      });
      return;
    }

    setBusy(true);
    try {
      let selectedPosition = activeSelectedSalePosition;
      if (requiresPositionSelection) {
        const positions = await fetchSellPositions();
        if (!positions) return;
        setSalePositions(positions);
        selectedPosition =
          positions.find(
            (position) => position.id === activeSelectedSalePosition?.id,
          ) ?? null;
        if (!selectedPosition && positions.length > 1) {
          setTradeModal("position-picker");
          return;
        }
        selectedPosition ??= positions[0] ?? null;
        if (!selectedPosition) {
          notify({
            variant: "warning",
            title: "Brak otwartych pozycji",
            category: NOTIFICATION_GROUPS.transactions,
            message: `Nie znaleziono otwartej pozycji ${instrument.symbol}.`,
          });
          return;
        }
        setSelectedSalePosition(selectedPosition);
        if (selectedPosition.remaining_quantity < sellQuantity) {
          notify({
            variant: "warning",
            title: "Za mała pozycja",
            category: NOTIFICATION_GROUPS.transactions,
            message: `Wybrana pozycja zawiera ${selectedPosition.remaining_quantity} szt. ${instrument.symbol}. Zmniejsz ilość sprzedaży.`,
          });
          return;
        }
      }

      const settlement = await estimateSaleSettlement({
        id_wallet: activePortfolio.walletId,
        symbol: instrument.symbol,
        quantity: sellQuantity,
        price: effectiveInstrumentPrice,
        positionId: selectedPosition?.id,
        currency: instrumentCurrency,
        exchange: instrument.exchange,
        fxRate,
      });

      openConfirmation({
        type: "SELL",
        quantity: sellQuantity,
        nativePrice: effectiveInstrumentPrice,
        unitPrice: sellUnitPrice,
        total: sellTotal,
        fxRate,
        pillarKey: instrument.pillarKey,
        leverage: selectedPosition?.leverage ?? heldAsset?.leverage ?? DEFAULT_LEVERAGE,
        tax: settlement.tax,
        positionId: selectedPosition?.id,
        position: selectedPosition ?? undefined,
        walletCredit: settlement.walletCredit,
        accountCredit: settlement.accountCredit,
      });
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się oszacować sprzedaży",
        category: NOTIFICATION_GROUPS.transactions,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmMissingPillar = async () => {
    if (!activePortfolio || !orderDraft) return;

    const pillar = getPillarOption(orderDraft.pillarKey);
    setBusy(true);

    try {
      const category = await createCategory(activePortfolio.walletId, {
        name: pillar.title,
        kind: orderDraft.pillarKey,
      });
      await reload();
      setTradeModal("confirmation");
      setOrderDraft({ ...orderDraft, categoryId: category.id });
      notify({
        variant: "success",
        title: "Dodano filar",
        category: NOTIFICATION_GROUPS.portfolio,
        message: `${pillar.title} został dodany do portfela ${activePortfolio.name}.`,
      });
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się dodać filaru",
        category: NOTIFICATION_GROUPS.portfolio,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmOrder = async () => {
    if (!activePortfolio || !orderDraft) return;

    if (orderDraft.type === "BUY" && orderDraft.categoryId === undefined) {
      notify({
        variant: "error",
        title: "Brak filaru",
        category: NOTIFICATION_GROUPS.transactions,
        message: "Nie można przypisać zakupu do filaru portfela.",
      });
      return;
    }

    hapticRigid();
    setBusy(true);

    try {
      const confirmNow = Date.now();
      const confirmSchedule = getMarketSchedule(
        instrument.exchange,
        instrument.symbol,
        instrument.quoteType,
      );
      const openNow = isScheduleAuthoritative(confirmSchedule)
        ? isMarketOpenAt(confirmNow, confirmSchedule)
        : instrument.isMarketOpen ||
          isMarketOpenAt(confirmNow, confirmSchedule);
      const orderScheduledAt = openNow
        ? confirmNow
        : resolveNextMarketOpen(confirmNow, confirmSchedule);

      const order = await createOrder({
        id_wallet: activePortfolio.walletId,
        category_id:
          orderDraft.type === "BUY" ? orderDraft.categoryId : undefined,
        symbol: instrument.symbol,
        name: instrument.name,
        exchange: instrument.exchange,
        currency: instrumentCurrency,
        type: orderDraft.type,
        quantity: orderDraft.quantity,
        reference_price: orderDraft.nativePrice,
        tolerance_percent: effectiveTolerance,
        fx_rate: orderDraft.fxRate,
        scheduled_at: isBond ? confirmNow : orderScheduledAt,
        leverage:
          orderDraft.type === "BUY"
            ? orderDraft.leverage
            : orderDraft.position?.leverage ?? DEFAULT_LEVERAGE,
        positionId: orderDraft.positionId,
      });

      let result: OrderExecutionResult | null = null;
      if (isBond || orderScheduledAt <= confirmNow + 60_000) {
        result = await executeOrder(order, {
          immediate: true,
          price: effectiveInstrumentPrice,
        });
      }

      await reload();
      if (orderDraft.type === "SELL" && requiresPositionSelection) {
        await refreshSalePositionSelection();
      }
      setTradeModal(null);
      setOrderDraft(null);

      if (!result) {
        const reservedText =
          orderDraft.type === "BUY" && order.reserved_amount > 0
            ? ` Zarezerwowano ${formatNativeMoney(order.reserved_amount, portfolioCurrency)}.`
            : "";
        const toleranceText =
          effectiveTolerance > 0
            ? ` Widełki cenowe: ±${effectiveTolerance.toLocaleString("pl-PL")}%.`
            : " Bez widełek cenowych — realizacja po cenie otwarcia rynku.";
        notify({
          variant: "info",
          title:
            orderDraft.type === "BUY"
              ? "Zlecenie kupna przyjęte"
              : "Zlecenie sprzedaży przyjęte",
          category: NOTIFICATION_GROUPS.transactions,
          message: `Zlecenie ${orderDraft.type === "BUY" ? "kupna" : "sprzedaży"} ${orderDraft.quantity} szt. ${instrument.symbol} zostanie zrealizowane ${formatMarketDateTime(orderScheduledAt, instrument.exchange, instrument.symbol, instrument.quoteType)}.${order.position_id ? ` Zamykana pozycja: #${order.position_id}.` : ""}${toleranceText}${reservedText}`,
        });
      } else if (result.status === "PENDING") {
        notify({
          variant: "warning",
          title: "Zlecenie oczekuje",
          category: NOTIFICATION_GROUPS.transactions,
          message:
            result.reason ??
            `Zlecenie ${orderDraft.type === "BUY" ? "kupna" : "sprzedaży"} ${orderDraft.quantity} szt. ${instrument.symbol} zostanie zrealizowane ${formatMarketDateTime(orderScheduledAt, instrument.exchange, instrument.symbol, instrument.quoteType)}.${order.position_id ? ` Zamykana pozycja: #${order.position_id}.` : ""}`,
        });
      }
    } catch (error) {
      notify({
        variant: "error",
        title: "Zlecenie nie zostało złożone",
        category: NOTIFICATION_GROUPS.transactions,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    } finally {
      setBusy(false);
    }
  };

  const marketStatusColor = marketOpenNow ? colors.positive : colors.negative;
  const pillar = getPillarOption(instrument.pillarKey);

  return (
    <View style={styles.container}>
      <View style={styles.instrumentMetaRow}>
        <View style={styles.instrumentNameCol}>
          <View style={styles.symbolBadgeRow}>
            <Text style={[styles.activeSymbol, { color: colors.text }]}>
              {instrument.symbol}
            </Text>
            <Text style={[styles.categoryBadge, { color: colors.accent }]}>
              {instrument.categoryLabel}
              {isLeveraged ? ` · ${leverage}:1` : ""}
            </Text>
          </View>
          <Text
            style={[styles.activeName, { color: colors.textMuted }]}
            numberOfLines={1}
          >
            {instrument.name}
          </Text>
        </View>

        <View style={styles.activePriceCol}>
          <Text style={[styles.activePrice, { color: colors.text }]}>
            {formatDisplayMoney(effectiveInstrumentPrice, instrumentCurrency)}
          </Text>
          <View style={styles.marketStatusRow}>
            <View
              style={[styles.statusDot, { backgroundColor: marketStatusColor }]}
            />
            <Text
              style={[styles.marketStatusText, { color: marketStatusColor }]}
            >
              {marketOpenNow ? "Otwarty" : "Zamknięty"}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryCell}>
          <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
            Posiadasz
          </Text>
          <Text style={[styles.summaryValue, { color: colors.text }]}>
            {ownedQuantity} szt.
          </Text>
        </View>
        <View style={[styles.summaryCell, styles.summaryCellRight]}>
          <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
            Wolne środki
          </Text>
          <Text style={[styles.summaryValue, { color: colors.text }]}>
            {formatDisplayMoney(cashBalance, portfolioCurrency)}
          </Text>
        </View>
      </View>

      {requiresPositionSelection && ownedQuantity > 0 ? (
        <Pressable
          onPress={handleOpenPositionPicker}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Wybierz pozycję do zamknięcia"
          style={[
            styles.positionSelector,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.borderGlass,
              opacity: busy ? 0.6 : 1,
            },
          ]}
        >
          <View style={styles.positionSelectorText}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              POZYCJA DO ZAMKNIĘCIA
            </Text>
            <Text style={[styles.summaryValue, { color: colors.text }]}>
              {activeSelectedSalePosition
                ? `${activeSelectedSalePosition.remaining_quantity} szt. · ${activeSelectedSalePosition.leverage}:1`
                : "Wybierz konkretną pozycję"}
            </Text>
          </View>
          <Ionicons name="chevron-down" size={18} color={colors.accent} />
        </Pressable>
      ) : null}

      <View style={[styles.divider, { backgroundColor: colors.borderGlass }]} />

      {canUseLeverage && (
        <View style={styles.leverageRow}>
          <Text style={[styles.leverageLabel, { color: colors.textMuted }]}>
            DŹWIGNIA
          </Text>
          <View style={styles.leverageChips}>
            {leverageOptions.map((value) => {
              const selected = leverage === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => {
                    hapticSelection();
                    setLeverage(value);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Ustaw dźwignię ${value}:1`}
                  style={[
                    styles.leverageChip,
                    {
                      borderColor: selected
                        ? colors.accent
                        : colors.borderGlass,
                      backgroundColor: selected
                        ? colors.accent + "22"
                        : "transparent",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.leverageChipText,
                      { color: selected ? colors.accent : colors.textMuted },
                    ]}
                  >
                    {value}x
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.quantitySelectorRow}>
        <Pressable
          onPress={handleToggleInputMode}
          accessibilityRole="button"
          accessibilityLabel={
            inputMode === "quantity"
              ? "Przełącz na kupowanie za kwotę"
              : "Przełącz na kupowanie za ilość"
          }
          hitSlop={8}
          style={({ pressed }) => [
            styles.modeToggle,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Reanimated.View style={modeRotationStyle}>
            <Ionicons name="sync-outline" size={18} color={colors.accent} />
          </Reanimated.View>
        </Pressable>

        <Pressable
          onPress={() => handleStepQuantity(-1)}
          accessibilityRole="button"
          accessibilityLabel="Zmniejsz ilość"
          style={({ pressed }) => [
            styles.stepBtn,
            {
              backgroundColor: colors.surfaceMuted,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons name="remove" size={18} color={colors.text} />
        </Pressable>

        <View
          style={[
            styles.quantityInputWrapper,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.accent,
            },
          ]}
        >
          <TextInput
            value={inputMode === "quantity" ? quantityStr : amountStr}
            onChangeText={
              inputMode === "quantity"
                ? setQuantityStr
                : (value) => setAmountStr(formatAmountInput(value))
            }
            keyboardType="numeric"
            style={[styles.quantityInput, { color: colors.text }]}
            textAlign="center"
          />
          <Text style={[styles.quantityUnit, { color: colors.textMuted }]}>
            {inputMode === "quantity"
              ? "szt."
              : currencySymbol(portfolioCurrency)}
          </Text>
        </View>

        <Pressable
          onPress={() => handleStepQuantity(1)}
          accessibilityRole="button"
          accessibilityLabel="Zwiększ ilość"
          style={({ pressed }) => [
            styles.stepBtn,
            {
              backgroundColor: colors.surfaceMuted,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons name="add" size={18} color={colors.text} />
        </Pressable>
      </View>

      {inputMode === "amount" && (
        <Text style={[styles.derivedQuantity, { color: colors.textMuted }]}>
          Otrzymasz:{" "}
          <Text style={{ color: colors.text, fontWeight: "700" }}>
            {parsedQuantity.toFixed(2)} szt.
          </Text>
        </Text>
      )}

      <View style={styles.quickShortcutsRow}>
        <Pressable onPress={handleSetMaxForBuy} hitSlop={6}>
          <Text style={[styles.shortcutBtnText, { color: colors.accent }]}>
            Maks. kupno
          </Text>
        </Pressable>
        {ownedQuantity > 0 && (
          <Pressable onPress={handleSetMaxForSell} hitSlop={6}>
            <Text style={[styles.shortcutBtnText, { color: colors.accent }]}>
              Całość ({ownedQuantity})
            </Text>
          </Pressable>
        )}
      </View>

      <View
        style={[styles.actionButtonsCol, sideBySide && styles.actionButtonsRow]}
      >
        <View style={[styles.actionCell, sideBySide && styles.actionCellRow]}>
          <Pressable
            onPress={handleExecuteBuy}
            disabled={!hasEnoughCash || busy}
            accessibilityRole="button"
            accessibilityLabel={`Zleć kupno ${parsedQuantity} szt. ${instrument.symbol} za ${formatNativeMoney(buyRequiredCash, portfolioCurrency)}`}
            style={({ pressed }) => [
              styles.tradeBtn,
              {
                backgroundColor: hasEnoughCash
                  ? colors.positive
                  : colors.surfaceMuted,
                opacity: !hasEnoughCash ? 0.55 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name="arrow-up-outline"
              size={16}
              color={hasEnoughCash ? "#ffffff" : colors.textMuted}
            />
            <Text
              style={[
                styles.tradeBtnText,
                { color: hasEnoughCash ? "#ffffff" : colors.textMuted },
              ]}
              numberOfLines={2}
            >
              Zleć kupno za{" "}
              {formatNativeMoney(buyRequiredCash, portfolioCurrency)}
            </Text>
          </Pressable>

          {!hasEnoughCash &&
            parsedQuantity > 0 &&
            effectiveInstrumentPrice > 0 && (
              <Text
                style={[styles.validationWarning, { color: colors.negative }]}
              >
                Brak wystarczającego depozytu (
                {formatNativeMoney(
                  Math.max(0, buyRequiredCash - cashBalance),
                  portfolioCurrency,
                )}
                ).
              </Text>
            )}
        </View>

        <View style={[styles.actionCell, sideBySide && styles.actionCellRow]}>
          <Pressable
            onPress={handleExecuteSell}
            disabled={!hasEnoughUnits || busy}
            accessibilityRole="button"
            accessibilityLabel={`Zleć sprzedaż ${sellQuantity} szt. ${instrument.symbol} za ${formatNativeMoney(sellCredit, portfolioCurrency)}`}
            style={({ pressed }) => [
              styles.tradeBtn,
              {
                backgroundColor: hasEnoughUnits
                  ? colors.negative
                  : colors.surfaceMuted,
                opacity: !hasEnoughUnits ? 0.55 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name="arrow-down-outline"
              size={16}
              color={hasEnoughUnits ? "#ffffff" : colors.textMuted}
            />
            <Text
              style={[
                styles.tradeBtnText,
                { color: hasEnoughUnits ? "#ffffff" : colors.textMuted },
              ]}
              numberOfLines={2}
            >
              Zleć sprzedaż za{" "}
              {formatNativeMoney(sellCredit, portfolioCurrency)}
            </Text>
          </Pressable>

          {!hasEnoughUnits && (
            <Text
              style={[styles.validationWarning, { color: colors.textMuted }]}
            >
              {ownedQuantity === 0
                ? "Brak pozycji w portfelu."
                : `Dostępne do sprzedaży: ${ownedQuantity} szt.`}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.spreadContainer}>
        <Text style={[styles.spreadText, { color: colors.textMuted }]}>
          Spread ({instrumentCurrency}): {spreadPercent.toLocaleString("pl-PL")}
          %{isBond ? " · Obligacje skarbowe bez spreadu" : ""}
          {isLeveraged
            ? ` · Dźwignia ${leverage}:1 · Wymagany depozyt: ${formatNativeMoney(buyRequiredCash, portfolioCurrency)}`
            : ""}
          {mismatch &&
            ` · Przewalutowanie (${instrumentCurrency} → ${portfolioCurrency}): ${fxFeePercent.toLocaleString("pl-PL")}%`}
        </Text>
      </View>

      <Modal
        visible={tradeModal !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        presentationStyle="overFullScreen"
        navigationBarTranslucent
        onRequestClose={() => {
          if (!busy) setTradeModal(null);
        }}
      >
        <NotificationHost />
        <View
          style={[
            styles.modalBackdrop,
            {
              backgroundColor:
                mode === "dark"
                  ? "rgba(13, 17, 23, 0.82)"
                  : "rgba(31, 35, 40, 0.58)",
            },
            isWeb && [webDialogStyles.backdrop, webBackdrop],
          ]}
        >
          <Pressable
            style={[
              StyleSheet.absoluteFill,
              isWeb && webDialogStyles.backdropPress,
            ]}
            tabIndex={isWeb ? -1 : undefined}
            onPress={closeTradeModal}
            disabled={busy}
            accessibilityLabel="Zamknij okno zlecenia"
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface,
              },
              isWeb && [webDialogStyles.card, webCard],
            ]}
          >
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={[
                styles.modalScrollContent,
                isWeb && styles.modalScrollContentWeb,
              ]}
              showsVerticalScrollIndicator={false}
            >
              {tradeModal === "missing-pillar" ? (
                <>
                  <View
                    style={[
                      styles.modalIcon,
                      isWeb && webDialogStyles.hidden,
                      { backgroundColor: pillar.color + "22" },
                    ]}
                  >
                    <Ionicons
                      name={pillar.icon}
                      size={28}
                      color={pillar.color}
                    />
                  </View>
                  <Text
                    style={[
                      styles.modalTitle,
                      { color: colors.text },
                      isWeb && webDialogStyles.title,
                    ]}
                  >
                    Brak filaru {pillar.title}
                  </Text>
                  <Text
                    style={[
                      styles.modalText,
                      { color: colors.textMuted },
                      isWeb && webDialogStyles.text,
                    ]}
                  >
                    Instrument {instrument.symbol} trafia automatycznie do
                    filaru {pillar.title}, którego nie ma jeszcze w portfelu{" "}
                    {activePortfolio?.name ?? ""}.
                  </Text>
                  <Text
                    style={[
                      styles.modalText,
                      { color: colors.textMuted },
                      isWeb && webDialogStyles.text,
                    ]}
                  >
                    Czy chcesz dodać ten filar i kontynuować zakup?
                  </Text>
                  <View
                    style={[
                      styles.modalActions,
                      isWeb && webDialogStyles.actions,
                    ]}
                  >
                    <Pressable
                      onPress={closeTradeModal}
                      disabled={busy}
                      style={[
                        styles.modalAction,
                        isWeb && webDialogStyles.button,
                        {
                          backgroundColor: "transparent",
                          borderColor: colors.textMuted + "55",
                          borderWidth: StyleSheet.hairlineWidth,
                        },
                        isWeb && webSecondary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modalActionText,
                          { color: colors.textMuted },
                          isWeb && [
                            webDialogStyles.buttonText,
                            { color: colors.text },
                          ],
                        ]}
                      >
                        Anuluj
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleConfirmMissingPillar}
                      disabled={busy}
                      style={[
                        styles.modalAction,
                        isWeb && webDialogStyles.button,
                        { backgroundColor: colors.accent },
                      ]}
                    >
                      {busy ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : (
                        <Text
                          style={[
                            styles.modalActionTextWhite,
                            isWeb && webDialogStyles.buttonText,
                          ]}
                        >
                          Dodaj i kontynuuj
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </>
              ) : tradeModal === "position-picker" ? (
                <>
                  <View
                    style={[
                      styles.modalIcon,
                      { backgroundColor: colors.accent + "22" },
                    ]}
                  >
                    <Ionicons
                      name="layers-outline"
                      size={28}
                      color={colors.accent}
                    />
                  </View>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Wybierz pozycję do zamknięcia
                  </Text>
                  <Text style={[styles.modalText, { color: colors.textMuted }]}>
                    Sprzedaż dotyczy wyłącznie wybranej partii {instrument.symbol}.
                  </Text>
                  {salePositions.map((position) => {
                    const positionCurrency =
                      position.currency?.trim().toUpperCase() ||
                      instrumentCurrency;
                    const purchaseValue =
                      position.remaining_quantity *
                      (position.buy_price_wallet && position.buy_price_wallet > 0
                        ? position.buy_price_wallet
                        : position.buy_price * fxRate);
                    const liquidationPrice = getLiquidationPrice(
                      position.buy_price,
                      position.leverage,
                    );

                    return (
                      <Pressable
                        key={position.id}
                        onPress={() => {
                          setSelectedSalePosition(position);
                          setTradeModal(null);
                        }}
                        accessibilityRole="button"
                        style={[
                          styles.positionOption,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor:
                              activeSelectedSalePosition?.id === position.id
                                ? colors.accent
                                : colors.borderGlass,
                          },
                        ]}
                      >
                        <View style={styles.positionOptionText}>
                          <Text
                            style={[
                              styles.positionOptionTitle,
                              { color: colors.text },
                            ]}
                          >
                            {position.name ?? position.symbol}
                          </Text>
                          <Text
                            style={[
                              styles.positionOptionDetail,
                              { color: colors.textMuted },
                            ]}
                          >
                            {position.remaining_quantity} szt. ·{" "}
                            {position.leverage}:1 · zakup{" "}
                            {new Date(position.opened_at).toLocaleDateString(
                              "pl-PL",
                            )}
                          </Text>
                          <Text
                            style={[
                              styles.positionOptionValue,
                              { color: colors.textMuted },
                            ]}
                          >
                            Wartość zakupu:{" "}
                            {formatDisplayMoney(purchaseValue, portfolioCurrency)}
                          </Text>
                          <Text
                            style={[
                              styles.positionOptionValue,
                              { color: colors.textMuted },
                            ]}
                          >
                            {liquidationPrice > 0
                              ? `Likwidacja przy: ${formatDisplayMoney(
                                  liquidationPrice,
                                  positionCurrency,
                                )}`
                              : "Brak ceny likwidacji"}
                          </Text>
                        </View>
                        {activeSelectedSalePosition?.id === position.id ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={20}
                            color={colors.accent}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                  <View style={styles.modalActions}>
                    <Pressable
                      onPress={() => setTradeModal(null)}
                      style={[
                        styles.modalAction,
                        {
                          backgroundColor: "transparent",
                          borderColor: colors.textMuted + "55",
                          borderWidth: StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.modalActionText,
                          { color: colors.textMuted },
                        ]}
                      >
                        Anuluj
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  <View
                    style={[
                      styles.modalIcon,
                      isWeb && webDialogStyles.hidden,
                      {
                        backgroundColor:
                          orderDraft?.type === "BUY"
                            ? colors.positiveGlass
                            : colors.negativeGlass,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        orderDraft?.type === "BUY"
                          ? "arrow-up-outline"
                          : "arrow-down-outline"
                      }
                      size={28}
                      color={
                        orderDraft?.type === "BUY"
                          ? colors.positive
                          : colors.negative
                      }
                    />
                  </View>
                  <Text
                    style={[
                      styles.modalTitle,
                      { color: colors.text },
                      isWeb && webDialogStyles.title,
                    ]}
                  >
                    Zlecenie{" "}
                    {orderDraft?.type === "BUY" ? "kupna" : "sprzedaży"}
                  </Text>

                  <View style={styles.summaryMetaRow}>
                    <View style={styles.summaryMetaColumn}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        INSTRUMENT
                      </Text>
                      <Text style={[styles.summaryVal, { color: colors.text }]}>
                        {instrument.symbol}
                      </Text>
                    </View>
                    <View style={styles.summaryMetaColumn}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        PORTFEL
                      </Text>
                      <Text style={[styles.summaryVal, { color: colors.text }]}>
                        {activePortfolio?.name ?? "-"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.summaryMetaRow}>
                    {orderDraft?.type === "BUY" ? (
                      <View style={styles.summaryMetaColumn}>
                        <Text
                          style={[
                            styles.summaryKey,
                            { color: colors.textMuted },
                          ]}
                        >
                          FILAR
                        </Text>
                        <Text
                          style={[styles.summaryVal, { color: colors.text }]}
                        >
                          {pillar.title}
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.summaryMetaColumn}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        SPREAD
                      </Text>
                      <Text style={[styles.summaryVal, { color: colors.text }]}>
                        {spreadPercent.toLocaleString("pl-PL")}% (
                        {instrumentCurrency})
                      </Text>
                    </View>
                  </View>

                  {mismatch ? (
                    <View style={styles.summaryMetaRow}>
                      <View style={styles.summaryMetaColumn}>
                        <Text
                          style={[
                            styles.summaryKey,
                            { color: colors.textMuted },
                          ]}
                        >
                          PRZEWALUTOWANIE
                        </Text>
                        <Text
                          style={[styles.summaryVal, { color: colors.text }]}
                        >
                          {instrumentCurrency} → {portfolioCurrency} ·{" "}
                          {fxFeePercent.toLocaleString("pl-PL")}%
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  <View style={styles.summaryMetaRow}>
                    <View style={styles.summaryMetaColumn}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        NETTO
                      </Text>
                      <Text style={[styles.summaryVal, { color: colors.text }]}>
                        {formatNativeMoney(
                          orderDraftAssetValue,
                          portfolioCurrency,
                        )}
                      </Text>
                    </View>
                    <View style={styles.summaryMetaColumn}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        {orderDraftChargeLabel}
                      </Text>
                      <Text style={[styles.summaryVal, { color: colors.text }]}>
                        {formatNativeMoney(orderDraftCharge, portfolioCurrency)}
                      </Text>
                    </View>
                  </View>

                  {draftIsLeveraged ? (
                    <View style={styles.summaryMetaRow}>
                      <View style={styles.summaryMetaColumn}>
                        <Text
                          style={[
                            styles.summaryKey,
                            { color: colors.textMuted },
                          ]}
                        >
                          {orderDraft?.type === "SELL"
                            ? "DŹWIGNIA EFEKTYWNA"
                            : "DŹWIGNIA"}
                        </Text>
                        <Text
                          style={[styles.summaryVal, { color: colors.text }]}
                        >
                          {draftLeverage.toLocaleString("pl-PL", {
                            maximumFractionDigits: 2,
                          })}
                          :1
                        </Text>
                      </View>
                      <View style={styles.summaryMetaColumn}>
                        <Text
                          style={[
                            styles.summaryKey,
                            { color: colors.textMuted },
                          ]}
                        >
                          {orderDraft?.type === "BUY"
                            ? "DEPOZYT"
                            : "EKSPOZYCJA"}
                        </Text>
                        <Text
                          style={[styles.summaryVal, { color: colors.text }]}
                        >
                          {formatNativeMoney(
                            orderDraft?.type === "BUY"
                              ? orderDraftTotal / draftLeverage
                              : orderDraftTotal,
                            portfolioCurrency,
                          )}
                        </Text>
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.summaryHighlightRow}>
                    <View style={styles.summaryHighlightColumn}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        ILOŚĆ
                      </Text>
                      <Text
                        style={[
                          styles.summaryHighlight,
                          { color: colors.text },
                        ]}
                      >
                        {formatNumber(
                          orderDraftQuantity,
                          orderDraftQuantity < 1 ? 3 : 2,
                        )}{" "}
                        szt.
                      </Text>
                    </View>
                  </View>

                  {orderDraft?.type === "SELL" ? (
                    <View style={styles.summaryMetaRow}>
                      <View style={styles.summaryMetaColumn}>
                        <Text
                          style={[
                            styles.summaryKey,
                            { color: colors.textMuted },
                          ]}
                        >
                          PODATEK (SZAC.)
                        </Text>
                        <Text
                          style={[styles.summaryVal, { color: colors.text }]}
                        >
                          {formatNativeMoney(
                            orderDraft.tax ?? 0,
                            portfolioCurrency,
                          )}
                        </Text>
                      </View>
                      <View style={styles.summaryMetaColumn}>
                        <Text
                          style={[
                            styles.summaryKey,
                            { color: colors.textMuted },
                          ]}
                        >
                          NA KONTO (SZAC.)
                        </Text>
                        <Text
                          style={[styles.summaryVal, { color: colors.text }]}
                        >
                          {formatNativeMoney(
                            orderDraft.accountCredit ??
                              Math.max(
                                0,
                                roundMoney(orderDraftCharge) -
                                  (orderDraft.tax ?? 0),
                              ),
                            portfolioCurrency,
                          )}
                        </Text>
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.summaryMetaRow}>
                    <View style={styles.summaryMetaColumn}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        REALIZACJA
                      </Text>
                      <Text style={[styles.summaryVal, { color: colors.text }]}>
                        {executionLabel}
                      </Text>
                    </View>
                  </View>

                  {bond ? (
                    <View style={styles.bondBlock}>
                      <View style={styles.summaryMetaRow}>
                        <View style={styles.summaryMetaColumn}>
                          <Text
                            style={[
                              styles.summaryKey,
                              { color: colors.textMuted },
                            ]}
                          >
                            {orderDraft?.type === "BUY"
                              ? "DATA WYKUPU"
                              : "OPŁATA PRZEDTERMINOWA"}
                          </Text>
                          <Text
                            style={[styles.summaryVal, { color: colors.text }]}
                          >
                            {orderDraft?.type === "BUY" && bondRedemptionDate
                              ? formatBondDate(bondRedemptionDate)
                              : getBondEarlyRedemptionFeeLabel(bond)}
                          </Text>
                        </View>
                        <View style={styles.summaryMetaColumn}>
                          <Text
                            style={[
                              styles.summaryKey,
                              { color: colors.textMuted },
                            ]}
                          >
                            OPROCENTOWANIE
                          </Text>
                          <Text
                            style={[styles.summaryVal, { color: colors.text }]}
                          >
                            {formatBondDecimal(bond.ratePercent)}% w skali roku
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.bondWarning,
                          { color: colors.textMuted },
                        ]}
                      >
                        {getBondEarlyRedemptionWarning(bond)}
                      </Text>
                    </View>
                  ) : null}

                  {bond ? (
                    <View style={styles.bondBlock}>
                      <View style={styles.summaryMetaRow}>
                        <View style={styles.summaryMetaColumn}>
                          <Text
                            style={[
                              styles.summaryKey,
                              { color: colors.textMuted },
                            ]}
                          >
                            CENA WYKUPU PRZEZ PAŃSTWO
                          </Text>
                          <Text
                            style={[styles.summaryVal, { color: colors.text }]}
                          >
                            {formatNativeMoney(
                              convertCurrency(
                                getBondMaturityUnitValue(bond) *
                                  (orderDraft?.quantity ?? 0),
                                BOND_CURRENCY,
                                portfolioCurrency,
                                rates,
                              ),
                              portfolioCurrency,
                            )}
                          </Text>
                        </View>
                        <View style={styles.summaryMetaColumn}>
                          <Text
                            style={[
                              styles.summaryKey,
                              { color: colors.textMuted },
                            ]}
                          >
                            ZYSK PO WYKUPIE
                          </Text>
                          <Text
                            style={[
                              styles.summaryVal,
                              { color: colors.positive },
                            ]}
                          >
                            +
                            {formatNativeMoney(
                              Math.max(
                                0,
                                convertCurrency(
                                  getBondMaturityUnitValue(bond) *
                                    (orderDraft?.quantity ?? 0),
                                  BOND_CURRENCY,
                                  portfolioCurrency,
                                  rates,
                                ) - orderDraftTotal,
                              ),
                              portfolioCurrency,
                            )}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ) : isZeroToleranceAsset ? null : (
                    <View style={styles.toleranceBlock}>
                      <Text
                        style={[styles.summaryKey, { color: colors.textMuted }]}
                      >
                        WIDEŁKI CENOWE
                      </Text>
                      <View style={styles.toleranceRow}>
                        {[0.5, 1, 2, 5].map((value) => {
                          const selected = toleranceValue === value;
                          return (
                            <Pressable
                              key={value}
                              onPress={() => {
                                hapticSelection();
                                setToleranceStr(
                                  String(value).replace(".", ","),
                                );
                              }}
                              style={[
                                styles.toleranceChip,
                                {
                                  borderColor: selected
                                    ? colors.accent
                                    : colors.borderGlass,
                                  backgroundColor: selected
                                    ? colors.accent + "22"
                                    : "transparent",
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.toleranceChipText,
                                  {
                                    color: selected
                                      ? colors.accent
                                      : colors.textMuted,
                                  },
                                ]}
                              >
                                ±{String(value).replace(".", ",")}%
                              </Text>
                            </Pressable>
                          );
                        })}
                        <View
                          style={[
                            styles.toleranceInputWrapper,
                            {
                              borderColor: colors.borderGlass,
                              backgroundColor: colors.surfaceMuted,
                            },
                          ]}
                        >
                          <TextInput
                            value={toleranceStr}
                            onChangeText={(value) =>
                              setToleranceStr(
                                value.replace(/[^0-9,.]/g, "").slice(0, 4),
                              )
                            }
                            keyboardType="numeric"
                            maxLength={4}
                            onBlur={() =>
                              setToleranceStr(
                                String(toleranceValue).replace(".", ","),
                              )
                            }
                            style={[
                              styles.toleranceInput,
                              { color: colors.text },
                            ]}
                            textAlign="center"
                          />
                          <Text
                            style={[
                              styles.toleranceUnit,
                              { color: colors.textMuted },
                            ]}
                          >
                            %
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}

                  <View
                    style={[
                      styles.modalActions,
                      isWeb && webDialogStyles.actions,
                    ]}
                  >
                    <Pressable
                      onPress={closeTradeModal}
                      disabled={busy}
                      style={[
                        styles.modalAction,
                        isWeb && webDialogStyles.button,
                        {
                          backgroundColor: "transparent",
                          borderColor: colors.textMuted + "55",
                          borderWidth: StyleSheet.hairlineWidth,
                        },
                        isWeb && webSecondary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modalActionText,
                          { color: colors.textMuted },
                          isWeb && [
                            webDialogStyles.buttonText,
                            { color: colors.text },
                          ],
                        ]}
                      >
                        Odrzuć
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleConfirmOrder}
                      disabled={busy}
                      style={[
                        styles.modalAction,
                        isWeb && webDialogStyles.button,
                        {
                          backgroundColor:
                            orderDraft?.type === "BUY"
                              ? colors.positive
                              : colors.negative,
                        },
                      ]}
                    >
                      {busy ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : (
                        <Text
                          style={[
                            styles.modalActionTextWhite,
                            isWeb && webDialogStyles.buttonText,
                          ]}
                        >
                          Złóż zlecenie
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 24,
    gap: 18,
  },
  instrumentMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  instrumentNameCol: {
    flex: 1,
  },
  symbolBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  activeSymbol: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  categoryBadge: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  activeName: {
    fontSize: 12,
    marginTop: 4,
  },
  activePriceCol: {
    alignItems: "flex-end",
  },
  activePrice: {
    fontSize: 16,
    fontWeight: "700",
  },
  marketStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  marketStatusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  summaryCell: {
    flex: 1,
  },
  summaryCellRight: {
    alignItems: "flex-end",
  },
  positionSelector: {
    minHeight: 58,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  positionSelectorText: {
    flex: 1,
  },
  positionOption: {
    width: "100%",
    minHeight: 64,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  positionOptionText: {
    flex: 1,
  },
  positionOptionTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  positionOptionDetail: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  positionOptionValue: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 3,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  leverageRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  leverageLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  leverageChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 6,
    flex: 1,
  },
  leverageChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  leverageChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  quantitySelectorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  modeToggle: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  quantityInputWrapper: {
    flex: 1,
    maxWidth: 200,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  quantityInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    paddingVertical: 0,
  },
  quantityUnit: {
    fontSize: 11,
    fontWeight: "600",
  },
  derivedQuantity: {
    fontSize: 11,
    textAlign: "center",
    marginTop: -6,
  },
  quickShortcutsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 22,
  },
  shortcutBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  spreadContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: -4,
    paddingHorizontal: 8,
  },
  spreadText: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    fontWeight: "500",
  },
  actionButtonsCol: {
    flexDirection: "column",
    gap: 14,
  },
  actionButtonsRow: {
    flexDirection: "row",
  },
  actionCell: {
    flex: 1,
  },
  actionCellRow: {
    flexBasis: 0,
  },
  tradeBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tradeBtnText: {
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "center",
  },
  validationWarning: {
    fontSize: 11,
    marginTop: 7,
    lineHeight: 15,
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "88%",
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 12,
  },
  modalScroll: {
    width: "100%",
  },
  modalScrollContent: {
    alignItems: "center",
  },
  modalScrollContentWeb: {
    alignItems: "stretch",
  },
  modalIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: "800",
    marginBottom: 10,
    textAlign: "center",
  },
  modalText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 8,
  },
  modalActions: {
    width: "100%",
    flexDirection: "row",
    gap: 8,
    marginTop: 16,
  },
  modalAction: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  modalActionText: {
    fontSize: 13,
    fontWeight: "600",
  },
  modalActionTextWhite: {
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
  },
  summaryMetaRow: {
    width: "100%",
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  summaryMetaColumn: {
    flex: 1,
  },
  summaryHighlightRow: {
    width: "100%",
    flexDirection: "row",
    gap: 12,
    marginBottom: 18,
  },
  summaryHighlightColumn: {
    flex: 1,
  },
  summaryKey: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  summaryVal: {
    fontSize: 13,
    fontWeight: "600",
  },
  summaryHighlight: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
  },
  bondBlock: {
    width: "100%",
    marginBottom: 16,
  },
  bondWarning: {
    fontSize: 11,
    lineHeight: 16,
  },
  toleranceBlock: {
    width: "100%",
    marginBottom: 16,
  },
  toleranceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
    marginBottom: 8,
  },
  toleranceChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  toleranceChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  toleranceInputWrapper: {
    width: 62,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  toleranceInput: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    paddingVertical: 0,
  },
  toleranceUnit: {
    fontSize: 11,
    fontWeight: "600",
  },
});
