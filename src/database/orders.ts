/**
 * Zlecenia kupna i sprzedaży (tabela `orders`): tworzenie, anulowanie i realizacja.
 *
 * Zlecenie powstaje ze statusem `PENDING`. Zlecenie kupna od razu rezerwuje
 * środki w portfelu: depozyt (wartość / dźwignia) z opłatami, a gdy zlecenie
 * czeka na otwarcie rynku — dodatkowo bufor widełek cenowych. Realizacja
 * ({@link executeOrder}) pobiera cenę:
 * - zlecenie natychmiastowe — bieżące notowanie albo cenę podaną przez wywołującego,
 * - zlecenie na otwarcie sesji — cenę otwarcia pierwszej świecy po `scheduled_at`
 * (dla kontraktów notowanych prawie całą dobę — świecy 5-minutowej),
 * - obligacje skarbowe — wartość nominalną.
 *
 * Gdy cena realizacji wychodzi poza widełki `tolerance_percent`, zlecenie jest
 * anulowane, a rezerwacja wraca do portfela. Po realizacji nadwyżka rezerwacji
 * nad faktycznym kosztem również wraca do portfela. O każdym wyniku użytkownik
 * dostaje powiadomienie.
 *
 * @module src/database/orders
 */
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

/** Kierunek zlecenia: `BUY` (kupno) albo `SELL` (sprzedaż). */
export type OrderType = TransactionType;
/** Stan zlecenia zapisany w bazie. */
export type OrderStatus = "PENDING" | "EXECUTED" | "CANCELLED";

/** Zlecenie zapisane w tabeli `orders`. */
export interface Order {
  id: number;
  /** Portfel, z którego zlecenie jest realizowane. */
  id_wallet: number;
  /** Kategoria aktywów, do której trafi kupiona pozycja (`null` przy sprzedaży). */
  category_id: number | null;
  /** Symbol instrumentu (np. `PKO`, `AAPL`). */
  symbol: string;
  /** Nazwa instrumentu do wyświetlenia. */
  name: string | null;
  /** Kod giełdy instrumentu. */
  exchange: string | null;
  /** Waluta notowań instrumentu. */
  currency: string | null;
  type: OrderType;
  /** Liczba sztuk. */
  quantity: number;
  /** Cena z chwili złożenia zlecenia — punkt odniesienia dla widełek. */
  reference_price: number;
  /** Dopuszczalne odchylenie ceny realizacji od `reference_price` (%, 0–50). */
  tolerance_percent: number;
  /** Kurs waluty instrumentu względem waluty portfela z chwili złożenia zlecenia. */
  fx_rate: number | null;
  /** Kwota zarezerwowana w portfelu (tylko kupno); po realizacji lub anulowaniu 0. */
  reserved_amount: number;
  /** Dźwignia (1 = bez dźwigni). */
  leverage: number;
  /** Identyfikator pozycji zamykanej przez zlecenie sprzedaży. */
  position_id: number | null;
  status: OrderStatus;
  /** Czas (ms), od którego zlecenie może zostać zrealizowane. */
  scheduled_at: number;
  /** Czas złożenia zlecenia (ms). */
  created_at: number;
  /** Czas realizacji albo anulowania (ms). */
  executed_at: number | null;
  /** Cena, po której zlecenie zrealizowano. */
  execution_price: number | null;
  /** Powód anulowania (np. cena poza widełkami). */
  failure_reason: string | null;
}

/**
 * Dane nowego zlecenia dla {@link createOrder}. Pola mają to samo znaczenie
 * co w {@link Order}; typ obejmuje zlecenia kupna i sprzedaży.
 */
export interface CreateOrderInput {
  id_wallet: number;
  /** Wymagane przy kupnie — kategoria, do której trafi pozycja. */
  category_id?: number;
  symbol: string;
  type: OrderType;
  quantity: number;
  reference_price: number;
  tolerance_percent: number;
  /** Czas realizacji; do minuty od `created_at` = zlecenie natychmiastowe (bez bufora widełek). */
  scheduled_at: number;
  /** Domyślnie teraz. */
  created_at?: number;
  fx_rate?: number;
  name?: string;
  exchange?: string;
  currency?: string;
  /** Domyślnie {@link DEFAULT_LEVERAGE}; maksimum zależy od filaru kategorii. */
  leverage?: number;
  /** Pozycja, którą ma zamknąć zlecenie sprzedaży. */
  positionId?: number;
}

/** Stan zlecenia po próbie realizacji (`PENDING` — nadal czeka, np. brak danych cenowych). */
export type OrderExecutionStatus = "EXECUTED" | "CANCELLED" | "PENDING";

/** Wynik próby realizacji zlecenia ({@link executeOrder}). */
export interface OrderExecutionResult {
  status: OrderExecutionStatus;
  /** Zlecenie po próbie realizacji (aktualny stan z bazy). */
  order: Order;
  /** Powód anulowania albo pozostawienia zlecenia jako oczekującego. */
  reason?: string;
}

/** Opcje {@link executeOrder}. */
export interface ExecuteOrderOptions {
  /** Realizuj od razu po bieżącej cenie, bez czekania na `scheduled_at`. */
  immediate?: boolean;
  /** Cena realizacji dla `immediate` (np. już pobrana przez ekran); bez niej — bieżące notowanie. */
  price?: number;
  /** Bieżący czas (ms) — pozwala testować realizację w zadanym momencie. */
  now?: number;
}

/** Zlecenia w trakcie realizacji — chroni przed podwójną realizacją tego samego zlecenia. */
const executingOrderIds = new Set<number>();
/**
 * Trwające przetwarzanie zleceń danego użytkownika — kolejne wywołania dostają ten sam wynik.
 */
const processingByUser = new Map<number, Promise<OrderExecutionResult[]>>();
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Baza po inicjalizacji (schemat i migracje). */
async function getReadyDatabase() {
  await initializeDatabase();
  return getDatabase();
}

/**
 * Formatuje cenę po polsku (2–4 miejsca po przecinku), opcjonalnie z kodem waluty.
 *
 * @param value Cena.
 * @param currency Kod waluty dopisywany po kwocie.
 * @returns Np. `106,9 PLN`.
 */
function formatPrice(value: number, currency?: string | null): string {
  const formatted = value.toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
  return currency ? `${formatted} ${currency}` : formatted;
}

/**
 * Data złożenia zlecenia w formacie polskim (do powiadomień).
 *
 * @param timestamp Czas w ms.
 * @returns Np. `12.12.2026`.
 */
function formatOrderDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("pl-PL");
}

/**
 * Czy realizacja pomija sprawdzanie widełek cenowych: obligacje skarbowe
 * (stała cena nominalna) oraz instrumenty notowane całą dobę lub prawie całą
 * dobę (krypto, kontrakty), dla których nie ma luki między sesjami.
 *
 * @param symbol Symbol instrumentu.
 * @param exchange Kod giełdy.
 * @returns `true`, gdy widełki nie obowiązują.
 */
function skipsPriceTolerance(
  symbol: string,
  exchange?: string | null,
): boolean {
  if (isTreasuryBond(symbol, exchange)) return true;
  const kind = getMarketSchedule(exchange, symbol).kind;
  return kind === "always" || kind === "futures";
}

/**
 * Powiadamia o zrealizowanym zleceniu (z kwotą zwrotu nadwyżki i podatku przy sprzedaży).
 *
 * @param order Zrealizowane zlecenie.
 * @param price Cena realizacji.
 * @param refund Nadwyżka rezerwacji zwrócona do portfela.
 * @param walletCurrency Waluta portfela.
 * @param tax Podatek od zysku (sprzedaż).
 */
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

/**
 * Powiadamia o zleceniu anulowanym automatycznie (np. cena poza widełkami).
 *
 * @param order Anulowane zlecenie.
 * @param reason Powód anulowania.
 * @param refund Zwrócona rezerwacja.
 * @param walletCurrency Waluta portfela.
 */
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

/**
 * Powiadamia o zleceniu anulowanym przez użytkownika.
 *
 * @param order Anulowane zlecenie.
 * @param refund Zwrócona rezerwacja.
 * @param walletCurrency Waluta portfela.
 */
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

/**
 * Waluta portfela.
 *
 * @param walletId Identyfikator portfela.
 * @returns Kod waluty albo `null`, gdy portfela nie ma.
 */
async function getWalletCurrency(walletId: number): Promise<string | null> {
  const database = await getReadyDatabase();
  const wallet = await database.getFirstAsync<{ currency: string | null }>(
    `SELECT currency FROM wallet WHERE id = ?`,
    walletId,
  );
  return wallet?.currency ?? null;
}

/**
 * Tworzy zlecenie oczekujące i przy kupnie rezerwuje środki (w jednej transakcji SQL).
 *
 * Rezerwacja przy kupnie = wartość (ilość × cena × kurs) z opłatami / dźwignia,
 * a dla zlecenia czekającego na otwarcie rynku dodatkowo × (1 + widełki).
 *
 * @param input Dane zlecenia.
 * @returns Zapisane zlecenie.
 * @throws Gdy dane są niepoprawne (ilość, cena, widełki 0–50%, data z przeszłości,
 * dźwignia poza zakresem filaru), kategoria nie należy do portfela albo brakuje środków.
 */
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

/**
 * Pobiera zlecenie.
 *
 * @param orderId Identyfikator zlecenia.
 * @returns Zlecenie.
 * @throws Gdy zlecenia nie ma.
 */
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

/**
 * Wszystkie zlecenia portfela, od najnowszych.
 *
 * @param walletId Identyfikator portfela.
 * @returns Lista zleceń.
 */
export async function getOrders(walletId: number): Promise<Order[]> {
  validateWalletId(walletId);
  const database = await getReadyDatabase();
  return database.getAllAsync<Order>(
    `SELECT * FROM orders WHERE id_wallet = ? ORDER BY created_at DESC, id DESC`,
    walletId,
  );
}

/**
 * Oczekujące zlecenia portfela, w kolejności realizacji.
 *
 * @param walletId Identyfikator portfela.
 * @returns Lista zleceń `PENDING`.
 */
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

/**
 * Oczekujące zlecenia ze wszystkich portfeli użytkownika, w kolejności realizacji.
 *
 * @param userId Identyfikator użytkownika.
 * @returns Lista zleceń `PENDING`.
 */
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

/**
 * Oznacza zlecenie jako zrealizowane (tylko jeśli nadal czeka).
 *
 * @param orderId Identyfikator zlecenia.
 * @param executionPrice Cena realizacji.
 * @param executedAt Czas realizacji (ms).
 * @returns Zlecenie po zmianie.
 */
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

/** Wynik {@link cancelPendingOrder}. */
interface CancelledOrderResult {
  /** Zlecenie po anulowaniu. */
  order: Order;
  /** Kwota zwrócona do portfela. */
  refund: number;
  /** Waluta portfela (do treści powiadomienia). */
  walletCurrency: string | null;
}

/**
 * Anuluje oczekujące zlecenie i zwraca rezerwację do portfela (w jednej transakcji SQL).
 *
 * @param order Zlecenie do anulowania.
 * @param reason Powód zapisany w `failure_reason`.
 * @param cancelledAt Czas anulowania (ms).
 * @returns Zlecenie po anulowaniu i kwota zwrotu.
 * @throws Gdy zlecenie nie jest już oczekujące.
 */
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

/**
 * Anuluje oczekujące zlecenie na prośbę użytkownika, zwraca rezerwację i wysyła powiadomienie.
 *
 * @param orderId Identyfikator zlecenia.
 * @param reason Powód zapisany przy zleceniu.
 * @returns Zlecenie po anulowaniu.
 * @throws Gdy zlecenia nie ma albo nie jest już oczekujące.
 */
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

/**
 * Cena otwarcia pierwszej dziennej świecy od `scheduled_at` (zlecenie na otwarcie sesji).
 * Gdy świeca nie ma ceny otwarcia, używa ceny zamknięcia.
 *
 * @param order Zlecenie.
 * @param now Bieżący czas (ms) — wyznacza, ile dni świec pobrać.
 * @returns Cena i czas świecy albo `null`, gdy danych jeszcze nie ma.
 */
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

/**
 * Bieżąca cena instrumentu (zlecenie natychmiastowe).
 *
 * @param order Zlecenie.
 * @returns Cena i czas teraz albo `null`, gdy notowania nie ma.
 */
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

/**
 * Próbuje zrealizować zlecenie.
 *
 * Kolejno: pobiera cenę realizacji (patrz opis modułu), sprawdza widełki,
 * zapisuje transakcję (`createTransaction` — pozycja, saldo, podatek), oznacza
 * zlecenie jako zrealizowane i zwraca nadwyżkę rezerwacji. Cena poza widełkami
 * albo błąd zapisu transakcji anuluje zlecenie ze zwrotem rezerwacji.
 *
 * Zlecenie już nieoczekujące, realizowane równolegle, zaplanowane na później
 * albo bez danych cenowych zostaje bez zmian (`PENDING`).
 *
 * @param order Zlecenie oczekujące.
 * @param options Realizacja natychmiastowa, cena i bieżący czas.
 * @returns Wynik realizacji.
 */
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

/**
 * Realizuje wszystkie zlecenia użytkownika, których czas już nadszedł.
 * Równoległe wywołania dla tego samego użytkownika dostają ten sam wynik.
 * Błąd jednego zlecenia nie przerywa pozostałych.
 *
 * @param userId Identyfikator użytkownika.
 * @param now Bieżący czas (ms).
 * @returns Wyniki dla zleceń, których realizację podjęto.
 */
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
