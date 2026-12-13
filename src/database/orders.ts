import { getStockCandles, getStockQuoteDetails } from "../api/marketService";
import { BOND_NOMINAL_VALUE, isTreasuryBond } from "../bonds";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";
import { resolvePillarKey } from "../portfolio/pillars";
import { applyTradePricing } from "../pricing";
import { DEFAULT_LEVERAGE, getMaxLeverage } from "../trading/leverage";
import { getMarketSchedule } from "../trading/marketHours";
import {
  calculateDeviationPercent,
  findExecutionCandle,
  getCandleLookbackDays,
  isWithinTolerance,
} from "../trading/orderMath";
import {
  normalizeAndValidateSymbol,
  validateCurrencyCode,
  validateDate,
  validateId,
  validateNumberReal,
  validateUserId,
  validateWalletId,
} from "./checkSecurityParam";
import {
  createTransaction,
  getDatabase,
  initializeDatabase,
  type TransactionType,
  type Wallet,
} from "./database";

export type OrderType = TransactionType;
export type OrderStatus = "PENDING" | "EXECUTED" | "CANCELLED";

export interface Order {
  id: number;
  id_wallet: number;
  category_id: number | null;
  symbol: string;
  name: string | null;
  exchange: string | null;
  currency: string | null;
  type: OrderType;
  quantity: number;
  reference_price: number;
  tolerance_percent: number;
  fx_rate: number | null;
  reserved_amount: number;
  leverage: number;
  /** Identyfikator pozycji zamykanej przez zlecenie sprzedaży. */
  position_id: number | null;
  status: OrderStatus;
  scheduled_at: number;
  created_at: number;
  executed_at: number | null;
  execution_price: number | null;
  failure_reason: string | null;
}

/**
 * Dane nowego zlecenia kupna lub sprzedaży.
 */
export interface CreateOrderInput {
  id_wallet: number;
  category_id?: number;
  symbol: string;
  type: OrderType;
  quantity: number;
  reference_price: number;
  tolerance_percent: number;
  scheduled_at: number;
  created_at?: number;
  fx_rate?: number;
  name?: string;
  exchange?: string;
  currency?: string;
  leverage?: number;
  /** Pozycja, którą ma zamknąć zlecenie sprzedaży. */
  positionId?: number;
}

export type OrderExecutionStatus = "EXECUTED" | "CANCELLED" | "PENDING";

export interface OrderExecutionResult {
  status: OrderExecutionStatus;
  order: Order;
  reason?: string;
}

export interface ExecuteOrderOptions {
  immediate?: boolean;
  price?: number;
  now?: number;
}

const executingOrderIds = new Set<number>();
const processingByUser = new Map<number, Promise<OrderExecutionResult[]>>();
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

async function getReadyDatabase() {
  await initializeDatabase();
  return getDatabase();
}

function formatPrice(value: number, currency?: string | null): string {
  const formatted = value.toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
  return currency ? `${formatted} ${currency}` : formatted;
}

function formatOrderDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("pl-PL");
}

function skipsPriceTolerance(
  symbol: string,
  exchange?: string | null,
): boolean {
  if (isTreasuryBond(symbol, exchange)) return true;
  const kind = getMarketSchedule(exchange, symbol).kind;
  return kind === "always" || kind === "futures";
}

function notifyExecuted(
  order: Order,
  price: number,
  refund: number,
  walletCurrency: string | null,
  tax: number,
): void {
  const refundText =
    refund > 0 && walletCurrency
      ? ` Zwrot ${formatPrice(refund, walletCurrency)} wrócił do wolnych środków.`
      : "";
  const taxText =
    order.type === "SELL" && tax > 0 && walletCurrency
      ? ` Odprowadzono podatek w kwocie ${formatPrice(tax, walletCurrency)}.`
      : "";
  const positionText =
    order.type === "SELL" && order.position_id
      ? ` Zamknięto pozycję #${order.position_id}.`
      : "";
  notify({
    variant: "success",
    title:
      order.type === "BUY"
        ? "Zlecenie kupna zrealizowane"
        : "Zlecenie sprzedaży zrealizowane",
    category: NOTIFICATION_GROUPS.transactions,
    message: `${order.symbol}: ${order.quantity} szt. po ${formatPrice(price, order.currency)}. Zlecenie z ${formatOrderDate(order.created_at)}.${positionText}${refundText}${taxText}`,
  });
}

function notifyCancelled(
  order: Order,
  reason: string,
  refund: number,
  walletCurrency: string | null,
): void {
  const refundText =
    refund > 0 && walletCurrency
      ? ` Zarezerwowane środki (${formatPrice(refund, walletCurrency)}) wróciły do portfela.`
      : "";
  notify({
    variant: "error",
    title:
      order.type === "BUY"
        ? "Zlecenie kupna anulowane"
        : "Zlecenie sprzedaży anulowane",
    category: NOTIFICATION_GROUPS.transactions,
    message: `Zlecenie ${order.type === "BUY" ? "kupna" : "sprzedaży"} z dnia ${formatOrderDate(order.created_at)} nie mogło zostać zrealizowane. Powód: ${reason}.${refundText}`,
  });
}

function notifyUserCancelled(
  order: Order,
  refund: number,
  walletCurrency: string | null,
): void {
  const refundText =
    refund > 0 && walletCurrency
      ? ` Zarezerwowane środki (${formatPrice(refund, walletCurrency)}) wróciły do portfela.`
      : "";
  notify({
    variant: "info",
    title:
      order.type === "BUY"
        ? "Zlecenie kupna anulowane"
        : "Zlecenie sprzedaży anulowane",
    category: NOTIFICATION_GROUPS.transactions,
    message: `Zlecenie ${order.type === "BUY" ? "kupna" : "sprzedaży"} z dnia ${formatOrderDate(order.created_at)} zostało anulowane przez użytkownika.${refundText}`,
  });
}

async function getWalletCurrency(walletId: number): Promise<string | null> {
  const database = await getReadyDatabase();
  const wallet = await database.getFirstAsync<{ currency: string | null }>(
    `SELECT currency FROM wallet WHERE id = ?`,
    walletId,
  );
  return wallet?.currency ?? null;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  validateWalletId(input.id_wallet);

  if (input.type !== "BUY" && input.type !== "SELL") {
    throw new Error("Nieprawidłowy typ zlecenia");
  }

  const symbol = normalizeAndValidateSymbol(input.symbol);
  const quantity = validateNumberReal(input.quantity);
  const referencePrice = validateNumberReal(input.reference_price);
  const tolerancePercent = validateNumberReal(input.tolerance_percent);
  const scheduledAt = validateDate(input.scheduled_at);
  const createdAt =
    input.created_at !== undefined
      ? validateDate(input.created_at)
      : Date.now();

  if (quantity <= 0 || referencePrice <= 0) {
    throw new Error("Ilość i cena muszą być większe od zera");
  }

  if (tolerancePercent < 0 || tolerancePercent > 50) {
    throw new Error("Widełki cenowe muszą mieścić się w zakresie 0–50%");
  }

  if (scheduledAt < createdAt - 60_000) {
    throw new Error("Data realizacji zlecenia nie może być z przeszłości");
  }

  const requestedLeverage =
    input.leverage !== undefined
      ? validateNumberReal(input.leverage)
      : DEFAULT_LEVERAGE;
  const positionId =
    input.positionId !== undefined
      ? validateId(input.positionId, "identyfikator pozycji")
      : null;

  if (requestedLeverage < DEFAULT_LEVERAGE || requestedLeverage > 100) {
    throw new Error("Nieprawidłowa dźwignia finansowa");
  }
  if (positionId !== null && input.type !== "SELL") {
    throw new Error("Pozycję można wskazać tylko dla zlecenia sprzedaży");
  }

  const isImmediate = scheduledAt <= createdAt + 60_000;

  let categoryId: number | null = null;
  if (input.type === "BUY") {
    if (input.category_id === undefined) {
      throw new Error(
        "Dla zlecenia kupna wymagany jest identyfikator kategorii",
      );
    }
    categoryId = validateId(input.category_id, "identyfikator kategorii");
  }

  const fxRate =
    input.fx_rate !== undefined ? validateNumberReal(input.fx_rate) : null;
  const currency = input.currency ? validateCurrencyCode(input.currency) : null;

  const database = await getReadyDatabase();
  let orderId = 0;
  let orderLeverage = requestedLeverage;

  await database.withTransactionAsync(async () => {
    const wallet = await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id = ?`,
      input.id_wallet,
    );

    if (!wallet) {
      throw new Error("Nie znaleziono portfela");
    }

    if (positionId !== null) {
      const position = await database.getFirstAsync<{
        id: number;
        remaining_quantity: number;
      }>(
        `SELECT p.id, p.remaining_quantity
         FROM positions p
         INNER JOIN category_assets c ON c.id = p.category_id
         WHERE p.id = ? AND c.wallet_id = ? AND p.symbol = ?`,
        positionId,
        input.id_wallet,
        symbol,
      );
      if (!position || position.remaining_quantity < quantity) {
        throw new Error(
          "Wybrana pozycja nie zawiera wystarczającej liczby jednostek",
        );
      }
    }

    if (categoryId !== null) {
      const category = await database.getFirstAsync<{
        id: number;
        kind: string | null;
        name: string | null;
      }>(
        `SELECT id, kind, name FROM category_assets
         WHERE id = ? AND wallet_id = ?`,
        categoryId,
        input.id_wallet,
      );
      if (!category) {
        throw new Error("Kategoria nie należy do wybranego portfela");
      }

      const maxLeverage = getMaxLeverage(
        resolvePillarKey(category.kind, category.name),
      );

      if (orderLeverage > maxLeverage) {
        throw new Error(
          `Maksymalna dźwignia dla tego filaru to ${maxLeverage}:1`,
        );
      }
    }

    let reservedAmount = 0;

    if (input.type === "BUY") {
      const instrumentCurrency = currency ?? wallet.currency;
      const rate = fxRate && fxRate > 0 ? fxRate : 1;
      const grossValue = quantity * referencePrice * rate;
      const pricedValue = applyTradePricing(
        grossValue,
        "BUY",
        instrumentCurrency,
        wallet.currency,
        symbol,
        input.exchange,
      );
      const marginValue = pricedValue / orderLeverage;
      // Bufor ±x% ma sens tylko wtedy, gdy zlecenie czeka na otwarcie rynku.
      reservedAmount = isImmediate
        ? marginValue
        : marginValue * (1 + tolerancePercent / 100);

      if (!Number.isFinite(reservedAmount) || reservedAmount <= 0) {
        throw new Error("Nie udało się wyliczyć kwoty rezerwacji");
      }

      if (wallet.balance + 1e-9 < reservedAmount) {
        throw new Error(
          "Niewystarczające środki w portfelu na zarezerwowanie kwoty zlecenia",
        );
      }

      const update = await database.runAsync(
        `UPDATE wallet
         SET balance = balance - ?
         WHERE id = ? AND balance >= ?`,
        reservedAmount,
        input.id_wallet,
        reservedAmount,
      );

      if (update.changes === 0) {
        throw new Error(
          "Niewystarczające środki w portfelu na zarezerwowanie kwoty zlecenia",
        );
      }
    }

    const result = await database.runAsync(
      `INSERT INTO orders
        (id_wallet, category_id, symbol, name, exchange, currency, type,
         quantity, reference_price, tolerance_percent, fx_rate, reserved_amount,
         leverage, position_id, status, scheduled_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
      input.id_wallet,
      categoryId,
      symbol,
      input.name ?? null,
      input.exchange ?? null,
      currency,
      input.type,
      quantity,
      referencePrice,
      tolerancePercent,
      fxRate,
      reservedAmount,
      orderLeverage,
      positionId,
      scheduledAt,
      createdAt,
    );

    orderId = result.lastInsertRowId;
  });

  return getOrder(orderId);
}

export async function getOrder(orderId: number): Promise<Order> {
  validateId(orderId, "identyfikator zlecenia");
  const database = await getReadyDatabase();
  const order = await database.getFirstAsync<Order>(
    `SELECT * FROM orders WHERE id = ?`,
    orderId,
  );
  if (!order) throw new Error("Nie znaleziono zlecenia");
  return order;
}

export async function getOrders(walletId: number): Promise<Order[]> {
  validateWalletId(walletId);
  const database = await getReadyDatabase();
  return database.getAllAsync<Order>(
    `SELECT * FROM orders WHERE id_wallet = ? ORDER BY created_at DESC, id DESC`,
    walletId,
  );
}

export async function getPendingOrders(walletId: number): Promise<Order[]> {
  validateWalletId(walletId);
  const database = await getReadyDatabase();
  return database.getAllAsync<Order>(
    `SELECT * FROM orders
     WHERE id_wallet = ? AND status = 'PENDING'
     ORDER BY scheduled_at ASC, id ASC`,
    walletId,
  );
}

export async function getPendingOrdersForUser(
  userId: number,
): Promise<Order[]> {
  validateUserId(userId);
  const database = await getReadyDatabase();
  return database.getAllAsync<Order>(
    `SELECT o.* FROM orders o
     INNER JOIN wallet w ON w.id = o.id_wallet
     WHERE w.id_user = ? AND o.status = 'PENDING'
     ORDER BY o.scheduled_at ASC, o.id ASC`,
    userId,
  );
}

async function markOrderExecuted(
  orderId: number,
  executionPrice: number,
  executedAt: number,
): Promise<Order> {
  const database = await getReadyDatabase();
  await database.runAsync(
    `UPDATE orders
     SET status = 'EXECUTED', executed_at = ?, execution_price = ?,
         failure_reason = NULL
     WHERE id = ? AND status = 'PENDING'`,
    executedAt,
    executionPrice,
    orderId,
  );
  return getOrder(orderId);
}

interface CancelledOrderResult {
  order: Order;
  refund: number;
  walletCurrency: string | null;
}

async function cancelPendingOrder(
  order: Order,
  reason: string,
  cancelledAt: number,
): Promise<CancelledOrderResult> {
  const database = await getReadyDatabase();
  let refund = 0;
  let walletCurrency: string | null = null;

  await database.withTransactionAsync(async () => {
    const result = await database.runAsync(
      `UPDATE orders
       SET status = 'CANCELLED', executed_at = ?, failure_reason = ?
       WHERE id = ? AND status = 'PENDING'`,
      cancelledAt,
      reason,
      order.id,
    );

    if (result.changes === 0) {
      throw new Error("Zlecenie nie oczekuje już na realizację");
    }

    if (order.reserved_amount > 0) {
      const wallet = await database.getFirstAsync<Wallet>(
        `SELECT * FROM wallet WHERE id = ?`,
        order.id_wallet,
      );

      if (wallet) {
        refund = order.reserved_amount;
        walletCurrency = wallet.currency;
        await database.runAsync(
          `UPDATE wallet SET balance = balance + ? WHERE id = ?`,
          refund,
          order.id_wallet,
        );
      }

      await database.runAsync(
        `UPDATE orders SET reserved_amount = 0 WHERE id = ?`,
        order.id,
      );
    }
  });

  return { order: await getOrder(order.id), refund, walletCurrency };
}

export async function cancelOrder(
  orderId: number,
  reason = "Anulowane przez użytkownika",
): Promise<Order> {
  validateId(orderId, "identyfikator zlecenia");
  const order = await getOrder(orderId);

  if (order.status !== "PENDING") {
    throw new Error("Zlecenie nie oczekuje już na realizację");
  }

  const result = await cancelPendingOrder(order, reason, Date.now());
  notifyUserCancelled(result.order, result.refund, result.walletCurrency);
  return result.order;
}

async function fetchHistoricalOpen(
  order: Order,
  now: number,
): Promise<{ price: number; timestamp: number } | null> {
  const days = getCandleLookbackDays(order.scheduled_at, now);
  const candles = await getStockCandles(
    order.symbol,
    "1d",
    days,
    order.exchange ?? undefined,
    { forceRefresh: true },
  );
  if (!candles || candles.length === 0) return null;

  const candle = findExecutionCandle(candles, order.scheduled_at);
  if (!candle) return null;

  const price = candle.open > 0 ? candle.open : candle.close;
  if (!Number.isFinite(price) || price <= 0) return null;

  return { price, timestamp: candle.timestamp };
}

/**
 * Realizacja zlecenia CFD na otwarciu sesji. Piątkowe zamknięcie i
 * niedzielne otwarcie dzieli luka, której dzienna świeca nie oddaje,
 * więc szukamy pierwszej świecy 5-minutowej po `scheduled_at`.
 */
async function fetchFuturesOpen(
  order: Order,
  now: number,
): Promise<{ price: number; timestamp: number } | null> {
  const elapsedDays = Math.max(
    0,
    Math.ceil((now - order.scheduled_at) / DAY_MS),
  );
  const days = Math.min(60, Math.max(7, elapsedDays + 2));
  const candles = await getStockCandles(
    order.symbol,
    "5m",
    days,
    order.exchange ?? undefined,
    { forceRefresh: true },
  );
  const candle = candles
    ? findExecutionCandle(candles, order.scheduled_at, 5 * MINUTE_MS)
    : null;

  if (!candle) return fetchHistoricalOpen(order, now);

  const price = candle.open > 0 ? candle.open : candle.close;
  if (!Number.isFinite(price) || price <= 0) {
    return fetchHistoricalOpen(order, now);
  }

  return { price, timestamp: candle.timestamp };
}

async function fetchCurrentPrice(
  order: Order,
): Promise<{ price: number; timestamp: number } | null> {
  const quote = await getStockQuoteDetails(
    order.symbol,
    order.exchange ?? undefined,
    { forceRefresh: true },
  );
  if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) return null;
  return { price: quote.price, timestamp: Date.now() };
}

export async function executeOrder(
  order: Order,
  options: ExecuteOrderOptions = {},
): Promise<OrderExecutionResult> {
  if (order.status !== "PENDING") {
    return { status: order.status, order };
  }

  if (executingOrderIds.has(order.id)) {
    return { status: "PENDING", order };
  }

  executingOrderIds.add(order.id);

  try {
    const now = options.now ?? Date.now();
    if (!options.immediate && order.scheduled_at > now) {
      return { status: "PENDING", order };
    }

    const execution = options.immediate
      ? options.price !== undefined && options.price > 0
        ? { price: options.price, timestamp: now }
        : await fetchCurrentPrice(order)
      : isTreasuryBond(order.symbol, order.exchange)
        ? { price: BOND_NOMINAL_VALUE, timestamp: now }
        : getMarketSchedule(order.exchange, order.symbol).kind === "futures"
          ? await fetchFuturesOpen(order, now)
          : await fetchHistoricalOpen(order, now);

    if (!execution) {
      return {
        status: "PENDING",
        order,
        reason: "Brak danych cenowych do realizacji zlecenia",
      };
    }

    if (
      !skipsPriceTolerance(order.symbol, order.exchange) &&
      !isWithinTolerance(
        order.reference_price,
        execution.price,
        order.tolerance_percent,
      )
    ) {
      const deviation = calculateDeviationPercent(
        order.reference_price,
        execution.price,
      );
      const reason = `Cena realizacji ${formatPrice(execution.price, order.currency)} odbiega od ceny referencyjnej ${formatPrice(order.reference_price, order.currency)} o ${deviation.toLocaleString("pl-PL", { maximumFractionDigits: 2 })}%, przy dozwolonych ±${order.tolerance_percent.toLocaleString("pl-PL", { maximumFractionDigits: 2 })}%`;
      const cancelled = await cancelPendingOrder(order, reason, now);
      notifyCancelled(
        cancelled.order,
        reason,
        cancelled.refund,
        cancelled.walletCurrency,
      );
      return { status: "CANCELLED", order: cancelled.order, reason };
    }

    let transaction: Awaited<ReturnType<typeof createTransaction>>;

    try {
      transaction = await createTransaction({
        symbol: order.symbol,
        type: order.type,
        quantity: order.quantity,
        price: execution.price,
        createdAt: execution.timestamp,
        id_wallet: order.id_wallet,
        category_id: order.category_id ?? undefined,
        name: order.name ?? undefined,
        exchange: order.exchange ?? undefined,
        currency: order.currency ?? undefined,
        fxRate: order.fx_rate ?? undefined,
        prepaidAmount: order.type === "BUY" ? order.reserved_amount : undefined,
        leverage: order.leverage > 0 ? order.leverage : 1,
        positionId: order.position_id ?? undefined,
      });
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message
          : "Nie udało się zrealizować zlecenia";
      const cancelled = await cancelPendingOrder(order, reason, now);
      notifyCancelled(
        cancelled.order,
        reason,
        cancelled.refund,
        cancelled.walletCurrency,
      );
      return { status: "CANCELLED", order: cancelled.order, reason };
    }

    const actualCost = transaction.total_wallet ?? 0;
    const refund =
      order.type === "BUY"
        ? Math.max(0, order.reserved_amount - actualCost)
        : 0;
    const walletCurrency = await getWalletCurrency(order.id_wallet);

    const executed = await markOrderExecuted(
      order.id,
      execution.price,
      execution.timestamp,
    );
    notifyExecuted(
      executed,
      execution.price,
      refund,
      walletCurrency,
      transaction.tax ?? 0,
    );
    return { status: "EXECUTED", order: executed };
  } finally {
    executingOrderIds.delete(order.id);
  }
}

export async function processPendingOrders(
  userId: number,
  now = Date.now(),
): Promise<OrderExecutionResult[]> {
  validateUserId(userId);

  const existing = processingByUser.get(userId);
  if (existing) return existing;

  const promise = (async () => {
    const orders = await getPendingOrdersForUser(userId);
    const results: OrderExecutionResult[] = [];
    for (const order of orders) {
      if (order.scheduled_at > now) continue;
      try {
        results.push(await executeOrder(order, { now }));
      } catch (error) {
        console.error(`Nie udało się przetworzyć zlecenia ${order.id}:`, error);
      }
    }
    return results;
  })();

  processingByUser.set(userId, promise);

  try {
    return await promise;
  } finally {
    processingByUser.delete(userId);
  }
}
