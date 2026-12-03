import { Platform } from "expo";
import * as SQLite from "expo-sqlite";
import { roundMoney } from "../currency";
import type { PortfolioPillarKey } from "../portfolio/types";
import { applyTradePricing } from "../pricing";
import { MAX_CUSTOM_ACCENTS, normalizeHexColor } from "../settings/color";
import {
  calculateFinancingCost,
  getFinancingRate,
} from "../trading/financing";
import { calculateCapitalGainsTax } from "../trading/tax";
import {
  normalizeAndValidateSymbol,
  validateAvatarUrl,
  validateCurrencyCode,
  validateDate,
  validateIconWallet,
  validateNumberReal,
  validateId,
  validateUserId,
  validateUserName,
  validateWalletId,
  validateWalletName,
  validateBoolean,
} from "./checkSecurityParam";
import { acquireDbLock } from "./dbLock";
import {
  ARTICLE_PARAGRAPH_SEPARATOR,
  EDUCATIONAL_ARTICLE_SEED,
  estimateReadMinutes,
  type ArticleSource,
  type EducationalArticle,
} from "./educationalArticles";

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;
let initializationPromise: Promise<void> | null = null;

export const MAX_WALLETS_PER_ACCOUNT = 5;

export async function getDatabase() {
  if (Platform.OS === "web") {
    const ok = await acquireDbLock();
    if (!ok) throw new Error("DB_OPEN_IN_OTHER_TAB");
  }
  databasePromise ??= SQLite.openDatabaseAsync("invest-simulator.db");
  return databasePromise;
}

// function getDatabase(): Promise<SQLite.SQLiteDatabase> {
//   databasePromise ??= SQLite.openDatabaseAsync("invest-simulator.db");
//   return databasePromise;
// }

export type TransactionType = "BUY" | "SELL";

export type AssetCategoryKind = "stocks" | "bonds" | "cfd" | "crypto" | "etf";

export interface UserProfile {
  id: number;
  username: string;
  pass_hash: string | null;
  avatar_uri: string | null;
  active: number;
  created_at: number;
}

export interface Transaction {
  id: number;
  symbol: string;
  type: TransactionType;
  quantity: number;
  price: number;
  created_at: number;
  id_wallet: number;
  name: string | null;
  exchange: string | null;
  currency: string | null;
  fx_rate: number | null;
  fee: number | null;
  total_wallet: number | null;
  category_id: number | null;
  financing_cost: number;
  tax: number;
}

export interface PortfolioItem {
  symbol: string;
  quantity: number;
  average_price: number;
}

export interface Wallet {
  id: number;
  balance: number;
  currency: string;
  id_user: number;
  name: string;
  icon: string;
}

export interface AssetCategory {
  id: number;
  name: string;
  wallet_id: number;
  kind: AssetCategoryKind | null;
}

export interface FavoriteAsset {
  id: number;
  user_id: number;
  symbol: string;
  counter: number;
  favorite: number;
}

export interface Position {
  id: number;
  category_id: number;
  symbol: string;
  initial_quantity: number;
  remaining_quantity: number;
  buy_price: number;
  opened_at: number;
  name: string | null;
  exchange: string | null;
  currency: string | null;
  buy_price_wallet: number | null;
  leverage: number;
}

export interface PortfolioSnapshot {
  wallet_id: number;
  snapshot_date: string;
  cash_balance: number;
  assets_value: number;
}

export interface CreateWalletInput {
  name: string;
  currency: string;
  balance?: number;
  icon?: string;
}

export interface CreateCategoryInput {
  name: string;
  kind?: AssetCategoryKind;
}

export interface CreatePositionInput {
  category_id: number;
  symbol: string;
  quantity: number;
  buy_price: number;
  opened_at?: number;
  name?: string;
  exchange?: string;
  currency?: string;
  buy_price_wallet?: number;
  leverage?: number;
}

export interface UpdatePositionInput {
  remaining_quantity?: number;
}

export interface CreateSnapshotInput {
  wallet_id: number;
  cash_balance: number;
  assets_value: number;
}

export interface CreateTransactionInput {
  symbol: string;
  type: TransactionType;
  quantity: number;
  price: number;
  createdAt?: number;
  id_wallet: number;
  category_id?: number;
  name?: string;
  exchange?: string;
  currency?: string;
  fxRate?: number;
  prepaidAmount?: number;
  leverage?: number;
}

export interface Settings {
  id: number;
  user_id: number;
  dark_mode: number;
  color_mode: string;
  multi_currency: number;
  font_size: string;
  biometric_enabled: number;
  currency: string;
}

export interface CustomAccentColor {
  id: number;
  user_id: number;
  color: string;
  position: number;
}

export interface NotificationSettings {
  id: number;
  user_id: number;
  notifications_enabled: number;
  push_notifications_enabled: number;
  portfolio: number;
  market: number;
  news: number;
  transactions: number;
  reminders: number;
}

export interface DailySnapshotValue {
  wallet_id: number;
  cash_balance: number;
  assets_value: number;
}

export async function initializeDatabase(): Promise<void> {
  initializationPromise ??= (async () => {
    const database = await getDatabase();

    await database.execAsync(`
    PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          username TEXT NOT NULL UNIQUE DEFAULT 'Investor',
          pass_hash TEXT,
          avatar_uri TEXT,
          active INTEGER DEFAULT 1,
          created_at INTEGER NOT NULL
        );

      



        CREATE TABLE IF NOT EXISTS wallet (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          balance REAL NOT NULL DEFAULT 10000,
          currency TEXT,
          id_user INTEGER ,
          name TEXT,
          icon TEXT DEFAULT 'wallet-outline',
          FOREIGN KEY (id_user) REFERENCES users (id)
        );

        CREATE TABLE IF NOT EXISTS category_assets (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          name TEXT,
          wallet_id INTEGER,
          kind TEXT,
          FOREIGN KEY (wallet_id) REFERENCES wallet (id)
        );

        CREATE TABLE IF NOT EXISTS positions (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          category_id INTEGER NOT NULL,     -- Jedyny klucz obcy (brak wallet_id!)
          symbol TEXT NOT NULL,
          initial_quantity REAL NOT NULL,   -- Ile kupiono na początku w tej paczce
          remaining_quantity REAL NOT NULL, -- Ile z tej paczki zostało
          buy_price REAL NOT NULL,          -- Dokładna cena zakupu
          opened_at INTEGER NOT NULL,
          name TEXT,
          exchange TEXT,
          currency TEXT,
          buy_price_wallet REAL,
          leverage REAL NOT NULL DEFAULT 1,
          FOREIGN KEY (category_id) REFERENCES category_assets (id)
        );

        CREATE TABLE IF NOT EXISTS portfolio_snapshots (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          wallet_id INTEGER NOT NULL,
          snapshot_date INTEGER NOT NULL,  -- numer dnia od 1970-01-01 (np. 2023-08-15 = 19600)
          cash_balance REAL NOT NULL,  -- Stan gotówki w danym dniu
          assets_value REAL NOT NULL,  -- Rynkowa wartość wszystkich aktywów w danym dniu
          FOREIGN KEY (wallet_id) REFERENCES wallet (id),
          UNIQUE(wallet_id, snapshot_date) -- Zapobiega dublom z tego samego dnia
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          symbol TEXT NOT NULL,
          type TEXT NOT NULL,
          quantity REAL NOT NULL,
          price REAL NOT NULL,
          created_at INTEGER NOT NULL,
          id_wallet INTEGER,
          name TEXT,
          exchange TEXT,
          currency TEXT,
          fx_rate REAL,
          fee REAL,
          total_wallet REAL,
          category_id INTEGER,
          financing_cost REAL NOT NULL DEFAULT 0,
          tax REAL NOT NULL DEFAULT 0,
          FOREIGN KEY (id_wallet) REFERENCES wallet (id)
        );

        CREATE TABLE IF NOT EXISTS orders (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          id_wallet INTEGER NOT NULL,
          category_id INTEGER,
          symbol TEXT NOT NULL,
          name TEXT,
          exchange TEXT,
          currency TEXT,
          type TEXT NOT NULL,
          quantity REAL NOT NULL,
          reference_price REAL NOT NULL,
          tolerance_percent REAL NOT NULL,
          fx_rate REAL,
          reserved_amount REAL NOT NULL DEFAULT 0,
          leverage REAL NOT NULL DEFAULT 1,
          status TEXT NOT NULL DEFAULT 'PENDING',
          scheduled_at INTEGER NOT NULL,
          created_at INTEGER NOT NULL,
          executed_at INTEGER,
          execution_price REAL,
          failure_reason TEXT,
          FOREIGN KEY (id_wallet) REFERENCES wallet (id)
        );

        CREATE INDEX IF NOT EXISTS idx_orders_status_scheduled
          ON orders (status, scheduled_at);

        CREATE TABLE IF NOT EXISTS favorite_assets (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          user_id INTEGER NOT NULL,
          symbol TEXT NOT NULL,
          counter INTEGER, -- Licznik odwiedzin lub interakcji z danym aktywem
          favorite INTEGER DEFAULT 0, -- 0 = nie ulubione, 1 = ulubione
          FOREIGN KEY (user_id) REFERENCES users (id)
        );

        CREATE TABLE IF NOT EXISTS notification_settings (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          user_id INTEGER NOT NULL UNIQUE,
          notifications_enabled INTEGER DEFAULT 0,
          push_notifications_enabled INTEGER DEFAULT 0,
          portfolio INTEGER DEFAULT 0,
          market INTEGER DEFAULT 0,
          news INTEGER DEFAULT 0,
          transactions INTEGER DEFAULT 0,
          reminders INTEGER DEFAULT 0,
          FOREIGN KEY (user_id) REFERENCES users (id)
        );

        CREATE TABLE IF NOT EXISTS settings (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          user_id INTEGER NOT NULL UNIQUE,
          dark_mode INTEGER DEFAULT '1',
          color_mode TEXT DEFAULT 'default',
          multi_currency INTEGER DEFAULT '0',
          font_size TEXT DEFAULT 'medium',
          biometric_enabled INTEGER DEFAULT '0',
          currency TEXT DEFAULT 'PLN',
          FOREIGN KEY (user_id) REFERENCES users (id)
        );

        CREATE TABLE IF NOT EXISTS custom_accent_colors (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          user_id INTEGER NOT NULL,
          color TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          UNIQUE (user_id, color),
          FOREIGN KEY (user_id) REFERENCES users (id)
        );

        CREATE TABLE IF NOT EXISTS category_article (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          category TEXT NOT NULL UNIQUE
        );

        CREATE TABLE IF NOT EXISTS article (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          title TEXT,
          text TEXT,              -- Treść; akapity rozdzielone pustą linią
          category_id INTEGER,
          slug TEXT NOT NULL UNIQUE, -- Stały identyfikator artykułu (np. 'edu-01')
          summary TEXT,           -- Krótkie podsumowanie wyświetlane na liście
          read_minutes INTEGER,   -- Szacowany czas czytania w minutach
          language TEXT DEFAULT 'pl',
          author TEXT,
          sort_order INTEGER DEFAULT 0,
          FOREIGN KEY (category_id) REFERENCES category_article (id)
        );

        -- Literatura i dokumenty cytowane w artykułach (każda pozycja raz)
        CREATE TABLE IF NOT EXISTS source (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          author TEXT NOT NULL,     -- Autor książki / instytucja, nie autor artykułu
          title TEXT NOT NULL,      -- Tytuł książki lub dokumentu
          publisher TEXT NOT NULL,
          year INTEGER NOT NULL,
          url TEXT,
          UNIQUE (author, title, year)
        );

        -- Powiązanie artykułu ze źródłami (relacja wiele do wielu)
        CREATE TABLE IF NOT EXISTS article_source (
          article_id INTEGER NOT NULL,
          source_id INTEGER NOT NULL,
          position INTEGER NOT NULL DEFAULT 0, -- Kolejność źródeł w artykule
          PRIMARY KEY (article_id, source_id),
          FOREIGN KEY (article_id) REFERENCES article (id),
          FOREIGN KEY (source_id) REFERENCES source (id)
        );

        CREATE TABLE IF NOT EXISTS saved_article (
          user_id INTEGER NOT NULL,
          saved_article_id INTEGER NOT NULL,
          PRIMARY KEY (user_id, saved_article_id),
          FOREIGN KEY (user_id) REFERENCES users (id),
          FOREIGN KEY (saved_article_id) REFERENCES article (id)
        );
  `);
    await migrateDatabase(database);
    await ensureWalletNameUniqueIndex(database);
    await seedDefaultData(database);
    await syncEducationalArticles(database);
  })();

  return initializationPromise;
}

async function ensureColumn(
  database: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  definition: string,
): Promise<void> {
  const columns = await database.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`,
  );
  if (columns.some((item) => item.name === column)) return;
  await database.execAsync(
    `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`,
  );
}

async function migrateDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  await ensureColumn(database, "category_assets", "kind", "TEXT");
  await ensureColumn(database, "positions", "name", "TEXT");
  await ensureColumn(database, "positions", "exchange", "TEXT");
  await ensureColumn(database, "positions", "currency", "TEXT");
  await ensureColumn(database, "positions", "buy_price_wallet", "REAL");
  await ensureColumn(
    database,
    "positions",
    "leverage",
    "REAL NOT NULL DEFAULT 1",
  );
  await ensureColumn(database, "transactions", "name", "TEXT");
  await ensureColumn(database, "transactions", "exchange", "TEXT");
  await ensureColumn(database, "transactions", "currency", "TEXT");
  await ensureColumn(database, "transactions", "fx_rate", "REAL");
  await ensureColumn(database, "transactions", "fee", "REAL");
  await ensureColumn(database, "transactions", "total_wallet", "REAL");
  await ensureColumn(database, "transactions", "category_id", "INTEGER");
  await ensureColumn(
    database,
    "transactions",
    "financing_cost",
    "REAL NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    database,
    "transactions",
    "tax",
    "REAL NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    database,
    "orders",
    "reserved_amount",
    "REAL NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    database,
    "orders",
    "leverage",
    "REAL NOT NULL DEFAULT 1",
  );
}

async function ensureDefaultWallet(
  database: SQLite.SQLiteDatabase,
  userId: number,
): Promise<void> {
  const existing = await database.getFirstAsync<{ id: number }>(
    `SELECT id FROM wallet WHERE id_user = ? LIMIT 1`,
    userId,
  );
  if (existing) return;

  await database.runAsync(
    `INSERT INTO wallet (id_user, balance, currency, name)
     SELECT ?, 10000, 'PLN', 'Główny portfel'
     WHERE NOT EXISTS (
       SELECT 1 FROM wallet WHERE id_user = ?
     )`,
    userId,
    userId,
  );
}

async function ensureWalletNameUniqueIndex(
  database: SQLite.SQLiteDatabase,
): Promise<void> {
  try {
    await database.execAsync(
      `CREATE UNIQUE INDEX IF NOT EXISTS wallet_user_name_unique
       ON wallet (id_user, name)`,
    );
  } catch (error) {
    console.warn(
      "Nie udało się utworzyć unikalnego indeksu nazw portfeli:",
      error,
    );
  }
}

async function seedDefaultData(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.runAsync(
    `INSERT OR IGNORE INTO users
      (id, username, pass_hash, avatar_uri, active, created_at)
     VALUES (1, 'Investor', NULL, NULL, 1, ?)`,
    Date.now(),
  );

  await ensureDefaultWallet(database, 1);

  const users = await database.getAllAsync<{ id: number }>(
    `SELECT id FROM users`,
  );
  for (const user of users) {
    await ensureDefaultWallet(database, user.id);
  }

  await database.runAsync(
    `INSERT OR IGNORE INTO settings
      (user_id, dark_mode, color_mode, multi_currency, font_size,
       biometric_enabled, currency)
     VALUES (1, 1, 'default', 0, 'medium', 0, 'PLN')`,
  );

  await database.runAsync(
    `INSERT OR IGNORE INTO notification_settings
      (user_id, notifications_enabled, push_notifications_enabled,
       portfolio, market, news, transactions, reminders)
     VALUES (1, 0, 0, 0, 0, 0, 0, 0)`,
  );
}

// Zapisuje artykuły edukacyjne dostarczane z aplikacją do tabel
// `category_article`, `article` i `article_source`. Artykuły są
// dopasowywane po `slug`, więc ich `id` (i zapisane zakładki) się nie zmienia.
// Artykuły usunięte z aplikacji znikają z bazy razem ze źródłami i zakładkami.
async function syncEducationalArticles(
  database: SQLite.SQLiteDatabase,
): Promise<void> {
  await database.withTransactionAsync(async () => {
    for (const category of new Set(
      EDUCATIONAL_ARTICLE_SEED.map((article) => article.category),
    )) {
      await database.runAsync(
        "INSERT OR IGNORE INTO category_article (category) VALUES (?)",
        category,
      );
    }

    for (const [index, article] of EDUCATIONAL_ARTICLE_SEED.entries()) {
      await database.runAsync(
        `INSERT INTO article
           (slug, title, text, summary, read_minutes, language, author,
            sort_order, category_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?,
           (SELECT id FROM category_article WHERE category = ?))
         ON CONFLICT(slug) DO UPDATE SET
           title = excluded.title,
           text = excluded.text,
           summary = excluded.summary,
           read_minutes = excluded.read_minutes,
           language = excluded.language,
           author = excluded.author,
           sort_order = excluded.sort_order,
           category_id = excluded.category_id`,
        article.id,
        article.title,
        article.content.join(ARTICLE_PARAGRAPH_SEPARATOR),
        article.summary,
        estimateReadMinutes(article),
        article.language,
        article.author,
        index,
        article.category,
      );

      const row = await database.getFirstAsync<{ id: number }>(
        "SELECT id FROM article WHERE slug = ?",
        article.id,
      );
      if (!row) throw new Error(`Nie udało się zapisać artykułu ${article.id}`);

      await database.runAsync(
        "DELETE FROM article_source WHERE article_id = ?",
        row.id,
      );
      for (const [position, source] of article.sources.entries()) {
        await database.runAsync(
          `INSERT INTO source (author, title, publisher, year, url)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(author, title, year) DO UPDATE SET
             publisher = excluded.publisher,
             url = excluded.url`,
          source.author,
          source.title,
          source.publisher,
          source.year,
          source.url ?? null,
        );
        await database.runAsync(
          `INSERT INTO article_source (article_id, source_id, position)
           SELECT ?, id, ? FROM source
           WHERE author = ? AND title = ? AND year = ?`,
          row.id,
          position,
          source.author,
          source.title,
          source.year,
        );
      }
    }

    // Usuwa artykuły wycofane z aplikacji (najpierw rekordy zależne).
    // Lista do usunięcia liczona w JS, aby każde zapytanie miało tylko parametry `?`.
    const currentSlugs = new Set(
      EDUCATIONAL_ARTICLE_SEED.map((article) => article.id),
    );
    const storedArticles = await database.getAllAsync<{
      id: number;
      slug: string;
    }>("SELECT id, slug FROM article");

    for (const { id, slug } of storedArticles) {
      if (currentSlugs.has(slug)) continue;
      await database.runAsync(
        "DELETE FROM saved_article WHERE saved_article_id = ?",
        id,
      );
      await database.runAsync(
        "DELETE FROM article_source WHERE article_id = ?",
        id,
      );
      await database.runAsync("DELETE FROM article WHERE id = ?", id);
    }

    // Źródła, których nie cytuje już żaden artykuł
    await database.runAsync(
      `DELETE FROM source
       WHERE id NOT IN (SELECT source_id FROM article_source)`,
    );
  });
}

async function getReadyDatabase(): Promise<SQLite.SQLiteDatabase> {
  await initializeDatabase();
  return getDatabase();
}

export async function getPortfolio(): Promise<PortfolioItem[]> {
  const database = await getReadyDatabase();

  return database.getAllAsync<PortfolioItem>(
    `SELECT
       symbol,
       SUM(CASE WHEN type = 'BUY' THEN quantity ELSE -quantity END) AS quantity,
       SUM(CASE WHEN type = 'BUY' THEN quantity * price ELSE 0 END)
         / NULLIF(SUM(CASE WHEN type = 'BUY' THEN quantity ELSE 0 END), 0)
         AS average_price
     FROM transactions
     GROUP BY symbol
     HAVING quantity > 0
     ORDER BY symbol`,
  );
}

///Get user profile by userId, returns null if not found. Default userId is 1.
export async function getUserProfile(userId = 1): Promise<UserProfile | null> {
  validateUserId(userId);

  const database = await getReadyDatabase();

  return (
    (await database.getFirstAsync<UserProfile>(
      `SELECT id, username, pass_hash, avatar_uri, active, created_at
     FROM users
     WHERE id = ?`,
      userId,
    )) ?? null
  );
}

export async function getUserProfiles(): Promise<UserProfile[]> {
  const database = await getReadyDatabase();

  return database.getAllAsync<UserProfile>(
    `SELECT id, username, pass_hash ,avatar_uri, active, created_at
     FROM users
     ORDER BY id ASC`,
  );
}

///Create a new user profile with the given username and optional avatar URI. Returns the created UserProfile.
export async function createUserProfile(input: {
  username: string;
  avatar_uri?: string | null;
}): Promise<UserProfile> {
  if (!input.username) throw new Error("Nazwa konta jest wymagana");

  const username = validateUserName(input.username);
  const avatar_uri = input.avatar_uri
    ? validateAvatarUrl(input.avatar_uri)
    : null;
  const database = await getReadyDatabase();
  console.log("Tworzenie profilu użytkownika:", username, avatar_uri);

  let userId: number = 0;

  await database.withTransactionAsync(async () => {
    const result = await database.runAsync(
      `INSERT INTO users (username, avatar_uri, created_at)
       VALUES (?, ?, ?)`,
      username,
      avatar_uri ?? null,
      Date.now(),
    );

    userId = result.lastInsertRowId;

    await ensureDefaultWallet(database, userId);

    await database.runAsync(
      `INSERT INTO settings
       (user_id, dark_mode, color_mode, multi_currency, font_size,
        biometric_enabled, currency)
       VALUES (?, 1, 'default', 0, 'medium', 0, 'PLN')`,
      userId,
    );

    await database.runAsync(
      `INSERT INTO notification_settings
       (user_id, notifications_enabled, push_notifications_enabled,
        portfolio, market, news, transactions, reminders)
       VALUES (?, 0, 0, 0, 0, 0, 0, 0)`,
      userId,
    );

    // return userId;
  });

  const profile = await getUserProfile(userId);

  if (!profile) {
    throw new Error("Nie udało się utworzyć konta");
  }

  return profile;
}

///Update user profile with the given changes. Returns the updated UserProfile.
export async function updateUserProfile(
  changes: Partial<Omit<UserProfile, "id">>,
  userId = 1,
): Promise<UserProfile> {
  validateUserId(userId);
  const database = await getReadyDatabase();
  const current = await getUserProfile(userId);
  if (!current) throw new Error("Nie znaleziono profilu użytkownika");

  const validatedUserName =
    changes.username !== undefined
      ? validateUserName(changes.username)
      : current.username;
  const validatedAvatarUrl =
    changes.avatar_uri !== undefined && changes.avatar_uri !== null
      ? validateAvatarUrl(changes.avatar_uri)
      : current.avatar_uri;

  const next = {
    username: validatedUserName,
    avatarUri: validatedAvatarUrl,
  };

  await database.runAsync(
    `UPDATE users
     SET username = ?, avatar_uri = ?
     WHERE id = ?`,
    next.username,
    next.avatarUri,
    userId,
  );

  const profile = await getUserProfile(userId);

  if (!profile) {
    throw new Error("Nie udało się odczytać zaktualizowanego profilu");
  }

  return profile;
}

export async function updateSettings(
  settings: Partial<Settings>,
): Promise<void> {
  const database = await getReadyDatabase();

  if (settings.user_id === undefined) {
    throw new Error("Nieprawidłowy identyfikator użytkownika");
  }
  validateUserId(settings.user_id);

  const currentSettings = await database.getFirstAsync<Settings>(
    `SELECT * FROM settings WHERE user_id = ?`,
    settings.user_id,
  );

  const nextSettings = {
    dark_mode: settings.dark_mode ?? currentSettings?.dark_mode ?? 1,
    color_mode: settings.color_mode ?? currentSettings?.color_mode ?? "default",
    multi_currency:
      settings.multi_currency ?? currentSettings?.multi_currency ?? 0,
    font_size: settings.font_size ?? currentSettings?.font_size ?? "medium",
    biometric_enabled:
      settings.biometric_enabled ?? currentSettings?.biometric_enabled ?? 0,
    currency: settings.currency ?? currentSettings?.currency ?? "PLN",
  };

  await database.runAsync(
    `UPDATE settings
     SET dark_mode = ?, color_mode = ?, multi_currency = ?, font_size = ?, biometric_enabled = ?, currency = ?
     WHERE user_id = ?`,
    nextSettings.dark_mode,
    nextSettings.color_mode,
    nextSettings.multi_currency,
    nextSettings.font_size,
    nextSettings.biometric_enabled,
    nextSettings.currency,
    settings.user_id,
  );

  const updatedSettings = await database.getFirstAsync<Settings>(
    `SELECT * FROM settings WHERE user_id = ?`,
    settings.user_id,
  );

  if (!updatedSettings) {
    throw new Error("Nie udało się odczytać zaktualizowanych ustawień");
  }
}

export async function getSettings(userId = 1): Promise<Settings | null> {
  validateUserId(userId);

  const database = await getReadyDatabase();

  return (
    (await database.getFirstAsync<Settings>(
      `SELECT * FROM settings WHERE user_id = ?`,
      userId,
    )) ?? null
  );
}

async function selectCustomAccentColors(
  userId: number,
): Promise<CustomAccentColor[]> {
  validateUserId(userId);
  const database = await getReadyDatabase();
  return database.getAllAsync<CustomAccentColor>(
    `SELECT id, user_id, color, position
     FROM custom_accent_colors
     WHERE user_id = ?
     ORDER BY position ASC, id ASC`,
    userId,
  );
}

/// Własne kolory motywu zapisane na koncie
export async function getCustomAccentColors(
  userId = 1,
): Promise<CustomAccentColor[]> {
  validateUserId(userId);
  return selectCustomAccentColors(userId);
}

export async function addCustomAccentColor(
  userId: number,
  color: string,
): Promise<CustomAccentColor> {
  validateUserId(userId);

  const normalized = normalizeHexColor(color);
  if (!normalized) throw new Error("Nieprawidłowy kolor");

  const existing = await selectCustomAccentColors(userId);

  if (existing.length >= MAX_CUSTOM_ACCENTS) {
    throw new Error(
      `Możesz zapisać maksymalnie ${MAX_CUSTOM_ACCENTS} własne kolory`,
    );
  }

  if (existing.some((item) => item.color === normalized)) {
    throw new Error("Ten kolor jest już zapisany");
  }

  const database = await getReadyDatabase();
  const position = existing.length;
  const result = await database.runAsync(
    `INSERT INTO custom_accent_colors (user_id, color, position)
     VALUES (?, ?, ?)`,
    userId,
    normalized,
    position,
  );

  return {
    id: result.lastInsertRowId,
    user_id: userId,
    color: normalized,
    position,
  };
}

export async function updateCustomAccentColor(
  userId: number,
  id: number,
  color: string,
): Promise<CustomAccentColor> {
  validateUserId(userId);
  validateId(id, "identyfikator koloru");

  const normalized = normalizeHexColor(color);
  if (!normalized) throw new Error("Nieprawidłowy kolor");

  const existing = await selectCustomAccentColors(userId);
  const target = existing.find((item) => item.id === id);

  if (!target) throw new Error("Nie znaleziono zapisanego koloru");

  if (existing.some((item) => item.id !== id && item.color === normalized)) {
    throw new Error("Ten kolor jest już zapisany");
  }

  const database = await getReadyDatabase();
  await database.runAsync(
    `UPDATE custom_accent_colors SET color = ? WHERE id = ? AND user_id = ?`,
    normalized,
    id,
    userId,
  );

  return { ...target, color: normalized };
}

export async function updateNotificationSettings(
  settings: Partial<NotificationSettings>,
): Promise<void> {
  const database = await getReadyDatabase();

  if (settings.user_id === undefined) {
    throw new Error("Nieprawidłowy identyfikator użytkownika");
  }
  validateUserId(settings.user_id);

  const currentSettings = await database.getFirstAsync<NotificationSettings>(
    `SELECT * FROM notification_settings WHERE user_id = ?`,
    settings.user_id,
  );

  const nextSettings = {
    notifications_enabled:
      settings.notifications_enabled ??
      currentSettings?.notifications_enabled ??
      0,
    push_notifications_enabled:
      settings.push_notifications_enabled ??
      currentSettings?.push_notifications_enabled ??
      0,
    portfolio: settings.portfolio ?? currentSettings?.portfolio ?? 0,
    market: settings.market ?? currentSettings?.market ?? 0,
    news: settings.news ?? currentSettings?.news ?? 0,
    transactions: settings.transactions ?? currentSettings?.transactions ?? 0,
    reminders: settings.reminders ?? currentSettings?.reminders ?? 0,
  };

  await database.runAsync(
    `UPDATE notification_settings
     SET notifications_enabled = ?, push_notifications_enabled = ?, portfolio = ?, market = ?, news = ?, transactions = ?, reminders = ?
     WHERE user_id = ?`,
    nextSettings.notifications_enabled,
    nextSettings.push_notifications_enabled,
    nextSettings.portfolio,
    nextSettings.market,
    nextSettings.news,
    nextSettings.transactions,
    nextSettings.reminders,
    settings.user_id,
  );

  const updatedSettings = await database.getFirstAsync<NotificationSettings>(
    `SELECT * FROM notification_settings WHERE user_id = ?`,
    settings.user_id,
  );

  if (!updatedSettings) {
    throw new Error(
      "Nie udało się odczytać zaktualizowanych ustawień powiadomień",
    );
  }
}

export async function getNotificationSettings(
  userId = 1,
): Promise<NotificationSettings | null> {
  validateUserId(userId);

  const database = await getReadyDatabase();

  return (
    (await database.getFirstAsync<NotificationSettings>(
      `SELECT * FROM notification_settings WHERE user_id = ?`,
      userId,
    )) ?? null
  );
}

export async function getWallet(
  userId: number,
  walletId: number,
): Promise<Wallet | null> {
  validateUserId(userId);
  validateWalletId(walletId);

  const database = await getReadyDatabase();

  return (
    (await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id_user = ? AND id = ?`,
      userId,
      walletId,
    )) ?? null
  );
}

export async function getWallets(userId: number): Promise<Wallet[]> {
  validateUserId(userId);

  const database = await getReadyDatabase();

  return database.getAllAsync<Wallet>(
    `SELECT * FROM wallet WHERE id_user = ? ORDER BY id ASC`,
    userId,
  );
}

export async function updateWallet(
  walletId: number,
  userId: number,
  changes: Partial<Omit<Wallet, "id" | "id_user">>,
): Promise<void> {
  validateWalletId(walletId);
  validateUserId(userId);

  const database = await getReadyDatabase();

  await database.withTransactionAsync(async () => {
    const currentWallet = await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id = ? AND id_user = ?`,
      walletId,
      userId,
    );

    if (!currentWallet) {
      throw new Error("Nie znaleziono portfela");
    }

    const nextWallet = {
      balance:
        changes.balance !== undefined
          ? validateNumberReal(changes.balance)
          : currentWallet.balance,
      currency:
        changes.currency !== undefined
          ? validateCurrencyCode(changes.currency)
          : currentWallet.currency,
      name:
        changes.name !== undefined
          ? validateWalletName(changes.name)
          : currentWallet.name,
      icon:
        changes.icon !== undefined
          ? validateIconWallet(changes.icon)
          : currentWallet.icon,
    };

    const duplicateName = await database.getFirstAsync<{ id: number }>(
      `SELECT id FROM wallet
       WHERE id_user = ? AND name = ? AND id <> ?
       LIMIT 1`,
      userId,
      nextWallet.name,
      walletId,
    );

    if (duplicateName) {
      throw new Error("Portfel o tej nazwie już istnieje");
    }

    await database.runAsync(
      `UPDATE wallet
      SET balance = ?, currency = ?, name = ?, icon = ?
      WHERE id = ? AND id_user = ?`,
      nextWallet.balance,
      nextWallet.currency,
      nextWallet.name,
      nextWallet.icon,
      walletId,
      userId,
    );

    const updatedWallet = await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id_user = ? AND id = ?`,
      userId,
      walletId,
    );

    if (!updatedWallet) {
      throw new Error("Nie udało się odczytać zaktualizowanego portfela");
    }
  });
}

export async function depositToWallet(
  walletId: number,
  userId: number,
  amount: number,
): Promise<void> {
  const value = validateNumberReal(amount);
  if (value <= 0) throw new Error("Kwota musi być większa od zera");
  await changeWalletBalance(walletId, userId, value);
}

export async function withdrawFromWallet(
  walletId: number,
  userId: number,
  amount: number,
): Promise<void> {
  const value = validateNumberReal(amount);
  if (value <= 0) throw new Error("Kwota musi być większa od zera");
  await changeWalletBalance(walletId, userId, -value);
}

export async function transferBetweenWallets(
  userId: number,
  fromWalletId: number,
  toWalletId: number,
  amount: number,
  targetAmount: number,
): Promise<void> {
  validateUserId(userId);
  validateWalletId(fromWalletId);
  validateWalletId(toWalletId);

  if (fromWalletId === toWalletId) {
    throw new Error("Nie można przelać środków do tego samego portfela");
  }

  const sourceAmount = validateNumberReal(amount);
  const destinationAmount = validateNumberReal(targetAmount);

  if (sourceAmount <= 0 || destinationAmount <= 0) {
    throw new Error("Kwota musi być większa od zera");
  }

  const database = await getReadyDatabase();

  await database.withTransactionAsync(async () => {
    const source = await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id = ? AND id_user = ?`,
      fromWalletId,
      userId,
    );
    const target = await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id = ? AND id_user = ?`,
      toWalletId,
      userId,
    );

    if (!source || !target) {
      throw new Error("Nie znaleziono portfela");
    }

    if (source.balance < sourceAmount) {
      throw new Error("Niewystarczające środki w portfelu");
    }

    await database.runAsync(
      `UPDATE wallet SET balance = balance - ? WHERE id = ? AND id_user = ?`,
      sourceAmount,
      fromWalletId,
      userId,
    );

    await database.runAsync(
      `UPDATE wallet SET balance = balance + ? WHERE id = ? AND id_user = ?`,
      destinationAmount,
      toWalletId,
      userId,
    );
  });
}

async function changeWalletBalance(
  walletId: number,
  userId: number,
  delta: number,
): Promise<void> {
  validateWalletId(walletId);
  validateUserId(userId);

  const database = await getReadyDatabase();

  await database.withTransactionAsync(async () => {
    const wallet = await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id = ? AND id_user = ?`,
      walletId,
      userId,
    );

    if (!wallet) {
      throw new Error("Nie znaleziono portfela");
    }

    const balance = wallet.balance + delta;

    if (balance < 0) {
      throw new Error("Niewystarczające środki w portfelu");
    }

    await database.runAsync(
      `UPDATE wallet SET balance = ? WHERE id = ? AND id_user = ?`,
      balance,
      walletId,
      userId,
    );
  });
}

export async function createWallet(
  userId: number,
  data: CreateWalletInput,
): Promise<Wallet> {
  validateUserId(userId);

  const name = validateWalletName(data.name);
  const currency = validateCurrencyCode(data.currency);
  const balance = data.balance ?? 10000;
  const icon = data.icon ? validateIconWallet(data.icon) : "wallet-outline";

  validateNumberReal(balance);

  const database = await getReadyDatabase();
  let walletId = 0;

  await database.withTransactionAsync(async () => {
    const walletCount = await database.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM wallet WHERE id_user = ?`,
      userId,
    );

    if ((walletCount?.count ?? 0) >= MAX_WALLETS_PER_ACCOUNT) {
      throw new Error("Możesz mieć maksymalnie 5 portfeli");
    }

    const duplicateName = await database.getFirstAsync<{ id: number }>(
      `SELECT id FROM wallet
       WHERE id_user = ? AND name = ?
       LIMIT 1`,
      userId,
      name,
    );

    if (duplicateName) {
      throw new Error("Portfel o tej nazwie już istnieje");
    }

    const result = await database.runAsync(
      `INSERT INTO wallet
       (id_user, balance, currency, name, icon)
       VALUES (?, ?, ?, ?, ?)`,
      userId,
      balance,
      currency,
      name,
      icon,
    );
    walletId = result.lastInsertRowId;
  });

  const wallet = await database.getFirstAsync<Wallet>(
    `SELECT * FROM wallet
     WHERE id = ? AND id_user = ?`,
    walletId,
    userId,
  );

  if (!wallet) {
    throw new Error("Nie udało się utworzyć portfela");
  }

  return wallet;
}

export async function deleteWallet(
  walletId: number,
  userId: number,
): Promise<void> {
  validateWalletId(walletId);
  validateUserId(userId);
  const database = await getReadyDatabase();

  await database.withTransactionAsync(async () => {
    const wallet = await getWallet(userId, walletId);

    if (!wallet) {
      throw new Error("Nie znaleziono portfela");
    }

    const walletCount = await database.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM wallet WHERE id_user = ?`,
      userId,
    );

    if ((walletCount?.count ?? 0) <= 1) {
      throw new Error("Konto musi mieć co najmniej jedno portfolio");
    }

    await database.runAsync(
      `DELETE FROM positions
       WHERE category_id IN (
         SELECT id FROM category_assets WHERE wallet_id = ?
       )`,
      walletId,
    );

    await database.runAsync(
      `DELETE FROM category_assets
       WHERE wallet_id = ?`,
      walletId,
    );

    await database.runAsync(
      `DELETE FROM orders
       WHERE id_wallet = ?`,
      walletId,
    );

    await database.runAsync(
      `DELETE FROM transactions
       WHERE id_wallet = ?`,
      walletId,
    );

    await database.runAsync(
      `DELETE FROM portfolio_snapshots
       WHERE wallet_id = ?`,
      walletId,
    );

    await database.runAsync(
      `DELETE FROM wallet
       WHERE id = ? AND id_user = ?`,
      walletId,
      userId,
    );
  });
}

export async function getCategories(
  walletId: number,
): Promise<AssetCategory[]> {
  validateWalletId(walletId);

  const database = await getReadyDatabase();

  return database.getAllAsync<AssetCategory>(
    `SELECT * FROM category_assets
     WHERE wallet_id = ?
     ORDER BY id ASC`,
    walletId,
  );
}

export async function createCategory(
  walletId: number,
  data: CreateCategoryInput,
): Promise<AssetCategory> {
  validateWalletId(walletId);

  const name = data.name.trim();

  if (name.length === 0 || name.length > 50) {
    throw new Error("Nieprawidłowa nazwa kategorii");
  }

  const kind = data.kind ?? null;
  if (
    kind !== null &&
    kind !== "stocks" &&
    kind !== "bonds" &&
    kind !== "cfd" &&
    kind !== "crypto" &&
    kind !== "etf"
  ) {
    throw new Error("Nieprawidłowy rodzaj filaru");
  }

  const wallet = await databaseWalletExists(walletId);

  if (!wallet) {
    throw new Error("Nie znaleziono portfela");
  }

  const database = await getReadyDatabase();

  const result = await database.runAsync(
    `INSERT INTO category_assets (name, wallet_id, kind)
     VALUES (?, ?, ?)`,
    name,
    walletId,
    kind,
  );

  const category = await database.getFirstAsync<AssetCategory>(
    `SELECT * FROM category_assets WHERE id = ?`,
    result.lastInsertRowId,
  );

  if (!category) {
    throw new Error("Nie udało się utworzyć kategorii");
  }

  return category;
}

async function databaseWalletExists(walletId: number): Promise<boolean> {
  validateWalletId(walletId);

  const database = await getReadyDatabase();

  const wallet = await database.getFirstAsync<{ id: number }>(
    `SELECT id FROM wallet WHERE id = ?`,
    walletId,
  );

  return wallet !== null;
}

export async function getPositions(walletId: number): Promise<Position[]> {
  validateWalletId(walletId);

  const database = await getReadyDatabase();

  return database.getAllAsync<Position>(
    `SELECT
       p.id,
       p.category_id,
       p.symbol,
       p.initial_quantity,
       p.remaining_quantity,
       p.buy_price,
       p.opened_at,
       p.name,
       p.exchange,
       p.currency,
       p.buy_price_wallet,
       p.leverage
     FROM positions p
     INNER JOIN category_assets c
       ON c.id = p.category_id
     WHERE c.wallet_id = ?
     ORDER BY p.opened_at DESC`,
    walletId,
  );
}

// Tylko do testów, nie używać w produkcji
export async function createPosition(
  categoryId: number,
  data: CreatePositionInput,
): Promise<Position> {
  validateId(categoryId, "identyfikator kategorii");

  const quantity = validateNumberReal(data.quantity);
  const buyPrice = validateNumberReal(data.buy_price);

  if (quantity <= 0 || buyPrice <= 0) {
    throw new Error("Ilość i cena muszą być większe od zera");
  }

  const symbol = normalizeAndValidateSymbol(data.symbol);
  const openedAt = data.opened_at ? validateDate(data.opened_at) : Date.now();

  const database = await getReadyDatabase();

  const category = await database.getFirstAsync<{ id: number }>(
    `SELECT id FROM category_assets WHERE id = ?`,
    categoryId,
  );

  if (!category) {
    throw new Error("Nie znaleziono kategorii aktywów");
  }

  const leverage =
    data.leverage !== undefined
      ? validateNumberReal(data.leverage)
      : 1;

  if (leverage < 1 || leverage > 100) {
    throw new Error("Nieprawidłowa dźwignia finansowa");
  }

  const result = await database.runAsync(
    `INSERT INTO positions
     (category_id, symbol, initial_quantity, remaining_quantity,
      buy_price, opened_at, name, exchange, currency, buy_price_wallet,
      leverage)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    categoryId,
    symbol,
    quantity,
    quantity,
    buyPrice,
    openedAt,
    data.name ?? null,
    data.exchange ?? null,
    data.currency ?? null,
    data.buy_price_wallet ?? null,
    leverage,
  );

  const position = await database.getFirstAsync<Position>(
    `SELECT * FROM positions WHERE id = ?`,
    result.lastInsertRowId,
  );

  if (!position) {
    throw new Error("Nie udało się utworzyć pozycji");
  }

  return position;
}

// Tylko do testów, nie używać w produkcji
export async function updatePosition(
  positionId: number,
  changes: UpdatePositionInput,
): Promise<void> {
  validateId(positionId, "identyfikator pozycji");

  if (changes.remaining_quantity === undefined) {
    throw new Error("Brak danych do aktualizacji pozycji");
  }

  const remainingQuantity = validateNumberReal(changes.remaining_quantity);

  if (remainingQuantity < 0) {
    throw new Error("Pozostała ilość nie może być ujemna");
  }

  const database = await getReadyDatabase();

  const result = await database.runAsync(
    `UPDATE positions
     SET remaining_quantity = ?
     WHERE id = ?`,
    remainingQuantity,
    positionId,
  );

  if (result.changes === 0) {
    throw new Error("Nie znaleziono pozycji");
  }
}

export async function getTransactions(
  walletId: number,
): Promise<Transaction[]> {
  validateWalletId(walletId);

  const database = await getReadyDatabase();

  return database.getAllAsync<Transaction>(
    `SELECT * FROM transactions
     WHERE id_wallet = ?
     ORDER BY created_at DESC`,
    walletId,
  );
}

// Główna funkcja do tworzenia transakcji kupna lub sprzedaży aktywów.
// Obsługuje zarówno transakcje typu "BUY", jak i "SELL", aktualizując odpowiednio stan portfela, pozycji oraz zapisując transakcję w bazie danych.
export async function createTransaction(
  input: CreateTransactionInput,
): Promise<Transaction> {
  validateWalletId(input.id_wallet);

  if (input.type !== "BUY" && input.type !== "SELL") {
    throw new Error("Nieprawidłowy typ transakcji");
  }

  const symbol = normalizeAndValidateSymbol(input.symbol);
  const quantity = validateNumberReal(input.quantity);
  const price = validateNumberReal(input.price);
  const createdAt =
    input.createdAt !== undefined ? validateDate(input.createdAt) : Date.now();
  const prepaidAmount =
    input.prepaidAmount !== undefined
      ? validateNumberReal(input.prepaidAmount)
      : 0;

  if (quantity <= 0 || price <= 0) {
    throw new Error("Ilość i cena muszą być większe od zera");
  }

  if (prepaidAmount < 0) {
    throw new Error("Nieprawidłowa kwota przedpłaty");
  }

  const leverage =
    input.leverage !== undefined ? validateNumberReal(input.leverage) : 1;

  if (leverage < 1 || leverage > 100) {
    throw new Error("Nieprawidłowa dźwignia finansowa");
  }

  if (input.type === "BUY") {
    if (input.category_id === undefined) {
      throw new Error(
        "Dla transakcji kupna wymagany jest identyfikator kategorii",
      );
    }
    validateId(input.category_id, "identyfikator kategorii");
  }

  const database = await getReadyDatabase();
  let transactionId = 0;

  await database.withTransactionAsync(async () => {
    const wallet = await database.getFirstAsync<Wallet>(
      `SELECT * FROM wallet WHERE id = ?`,
      input.id_wallet,
    );

    if (!wallet) {
      throw new Error("Nie znaleziono portfela");
    }

    const instrumentCurrency =
      input.currency?.trim().toUpperCase() || wallet.currency;
    const fxRate = input.fxRate && input.fxRate > 0 ? input.fxRate : 1;
    const grossValue = quantity * price;
    const convertedGross = grossValue * fxRate;
    const totalValue = applyTradePricing(
      convertedGross,
      input.type,
      instrumentCurrency,
      wallet.currency,
      input.symbol,
      input.exchange,
    );
    const fee = Math.abs(totalValue - convertedGross);
    const buyPriceWallet = totalValue / quantity;
    const marginValue = totalValue / leverage;
    let walletTotal = marginValue;
    let financingCost = 0;
    let tax = 0;

    if (input.type === "BUY") {
      if (wallet.balance + prepaidAmount + 1e-9 < marginValue) {
        throw new Error("Niewystarczające środki w portfelu");
      }

      let categoryId: number;
      if (input.category_id === undefined) {
        throw new Error(
          "Dla transakcji kupna wymagany jest identyfikator kategorii",
        );
      }
      categoryId = validateId(
        input.category_id,
        "identyfikator kategorii",
      );

      const category = await database.getFirstAsync<AssetCategory>(
        `SELECT id, name, wallet_id
         FROM category_assets
         WHERE id = ? AND wallet_id = ?`,
        categoryId,
        input.id_wallet,
      );

      if (!category) {
        throw new Error("Kategoria nie należy do wybranego portfela");
      }

      await database.runAsync(
        `INSERT INTO positions
         (category_id, symbol, initial_quantity, remaining_quantity,
          buy_price, opened_at, name, exchange, currency, buy_price_wallet,
          leverage)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        input.category_id,
        symbol,
        quantity,
        quantity,
        price,
        createdAt,
        input.name ?? null,
        input.exchange ?? null,
        instrumentCurrency,
        buyPriceWallet,
        leverage,
      );

      await database.runAsync(
        `UPDATE wallet
         SET balance = balance - ?
         WHERE id = ?`,
        marginValue - prepaidAmount,
        input.id_wallet,
      );
    } else {
      const positions = await database.getAllAsync<
        Position & { category_kind: string | null }
      >(
        `SELECT p.*, c.kind AS category_kind
         FROM positions p
         INNER JOIN category_assets c
           ON c.id = p.category_id
         WHERE c.wallet_id = ?
           AND p.symbol = ?
           AND p.remaining_quantity > 0
         ORDER BY p.opened_at ASC, p.id ASC`,
        input.id_wallet,
        symbol,
      );

      const availableQuantity = positions.reduce(
        (sum, position) => sum + position.remaining_quantity,
        0,
      );

      if (availableQuantity < quantity) {
        throw new Error("Niewystarczająca ilość aktywa do sprzedaży");
      }

      const sellUnitValue = totalValue / quantity;
      let quantityToSell = quantity;
      let creditedValue = 0;
      let realizedProfit = 0;

      for (const position of positions) {
        if (quantityToSell <= 0) {
          break;
        }

        const soldFromPosition = Math.min(
          position.remaining_quantity,
          quantityToSell,
        );
        const positionLeverage =
          position.leverage > 0 ? position.leverage : 1;
        const positionBuyPrice =
          position.buy_price_wallet && position.buy_price_wallet > 0
            ? position.buy_price_wallet
            : position.buy_price * fxRate;
        const notional = positionBuyPrice * soldFromPosition;
        const margin = notional / positionLeverage;
        const borrowed = Math.max(0, notional - margin);
        const lotFinancing = calculateFinancingCost(
          borrowed,
          getFinancingRate(
            position.category_kind as PortfolioPillarKey | null,
          ),
          position.opened_at,
          createdAt,
        );
        financingCost += lotFinancing;

        const profit =
          (sellUnitValue - positionBuyPrice) * soldFromPosition -
          lotFinancing;
        realizedProfit += profit;
        creditedValue += Math.max(0, margin + profit);

        await database.runAsync(
          `UPDATE positions
           SET remaining_quantity = remaining_quantity - ?
           WHERE id = ?`,
          soldFromPosition,
          position.id,
        );

        quantityToSell -= soldFromPosition;
      }

      tax = roundMoney(calculateCapitalGainsTax(realizedProfit));
      walletTotal = Math.max(0, roundMoney(creditedValue) - tax);

      await database.runAsync(
        `UPDATE wallet
         SET balance = balance + ?
         WHERE id = ?`,
        walletTotal,
        input.id_wallet,
      );
    }

    const result = await database.runAsync(
      `INSERT INTO transactions
       (symbol, type, quantity, price, created_at, id_wallet, name, exchange,
        currency, fx_rate, fee, total_wallet, category_id, financing_cost, tax)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      symbol,
      input.type,
      quantity,
      price,
      createdAt,
      input.id_wallet,
      input.name ?? null,
      input.exchange ?? null,
      instrumentCurrency,
      fxRate,
      fee,
      walletTotal,
      input.category_id ?? null,
      financingCost,
      tax,
    );

    transactionId = result.lastInsertRowId;
  });

  const transaction = await database.getFirstAsync<Transaction>(
    `SELECT * FROM transactions WHERE id = ?`,
    transactionId,
  );

  if (!transaction) {
    throw new Error("Nie udało się odczytać utworzonej transakcji");
  }

  return transaction;
}

// Funkcja do pobierania wszystkich snapshotów portfela dla danego identyfikatora portfela.
// Snapshoty beda wykorzystane do analizy historycznej portfela,
// np. do tworzenia wykresów wartości portfela w czasie.
export async function getPortfolioSnapshots(
  walletId: number,
): Promise<PortfolioSnapshot[]> {
  validateWalletId(walletId);

  const database = await getReadyDatabase();

  return database.getAllAsync<PortfolioSnapshot>(
    `SELECT * FROM portfolio_snapshots
     WHERE wallet_id = ?
     ORDER BY snapshot_date DESC`,
    walletId,
  );
}

function getCurrentDayNumber(): number {
  return Math.floor(Date.now() / 86_400_000);
}

export async function createPortfolioSnapshot(
  input: CreateSnapshotInput,
): Promise<PortfolioSnapshot> {
  validateWalletId(input.wallet_id);

  const cashBalance = validateNumberReal(input.cash_balance);
  const assetsValue = validateNumberReal(input.assets_value);

  if (cashBalance < 0 || assetsValue < 0) {
    throw new Error("Wartości snapshotu nie mogą być ujemne");
  }

  const snapshotDate = getCurrentDayNumber();
  const database = await getReadyDatabase();

  await database.withTransactionAsync(async () => {
    const wallet = await database.getFirstAsync<{ id: number }>(
      `SELECT id
       FROM wallet
       WHERE id = ?`,
      input.wallet_id,
    );

    if (!wallet) {
      throw new Error("Nie znaleziono portfela");
    }

    await database.runAsync(
      `INSERT INTO portfolio_snapshots
       (wallet_id, snapshot_date, cash_balance, assets_value)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(wallet_id, snapshot_date)
       DO UPDATE SET
         cash_balance = excluded.cash_balance,
         assets_value = excluded.assets_value`,
      input.wallet_id,
      snapshotDate,
      cashBalance,
      assetsValue,
    );
  });

  const snapshot = await database.getFirstAsync<PortfolioSnapshot>(
    `SELECT *
     FROM portfolio_snapshots
     WHERE wallet_id = ? AND snapshot_date = ?`,
    input.wallet_id,
    snapshotDate,
  );

  if (!snapshot) {
    throw new Error("Nie udało się odczytać snapshotu portfela");
  }

  return snapshot;
}

// Funkcja do tworzenia codziennych snapshotów portfela.
// Trzeba ją wywoływać codziennie, aby zapisywać stan portfela w danym dniu.
export async function createDailySnapshots(
  userId: number,
  values: DailySnapshotValue[],
): Promise<PortfolioSnapshot[]> {
  validateUserId(userId);

  const wallets = await getWallets(userId);
  const snapshots: PortfolioSnapshot[] = [];

  for (const wallet of wallets) {
    const value = values.find((item) => item.wallet_id === wallet.id);

    if (!value) {
      throw new Error(
        `Brak wyceny dla portfela o identyfikatorze ${wallet.id}`,
      );
    }

    const snapshot = await createPortfolioSnapshot({
      wallet_id: wallet.id,
      cash_balance: value.cash_balance,
      assets_value: value.assets_value,
    });

    snapshots.push(snapshot);
  }

  return snapshots;
}

/**
* Funkcja getFavoriteAssets pobiera wszystkie ulubione aktywa danego użytkownika z bazy danych.
* @param {number} userId - Identyfikator użytkownika, dla którego pobierane są ulubione aktywa.
* @returns {Promise<FavoriteAsset[]>} - Zwraca obietnicę, która rozwiązuje się z listą ulubionych aktywów.
* @throws {Error} - Rzuca błąd, jeśli identyfikator użytkownika jest nieprawidłowy.
*/
export async function getFavoriteAssets(
  userId: number
): Promise<FavoriteAsset[]> {
  validateUserId(userId);

  const database = await getReadyDatabase();

  return database.getAllAsync<FavoriteAsset>(
    `SELECT * FROM favorite_assets WHERE user_id = ? ORDER BY id ASC`,
    userId,
  );
  
}

/**
* Funkcja addFavoriteAsset dodaje ulubione aktywo danego użytkownika do bazy danych.
* @param {number} userId - Identyfikator użytkownika, dla którego dodawane jest ulubione aktywo.
* @param {string} symbol - Symbol aktywa, które ma zostać dodane.
* @param {number} [favorite] - Opcjonalny parametr określający, czy aktywo jest ulubionym (1) czy nie (0).
* @returns {Promise<FavoriteAsset>} - Zwraca obietnicę, która rozwiązuje się po zakończeniu operacji dodawania.
* @throws {Error} - Rzuca błąd, jeśli dane wejściowe są nieprawidłowe.
*/
export async function addFavoriteAsset(
  userId: number,
  symbol: string,
  favorite?: number
): Promise<FavoriteAsset> {
  validateUserId(userId);
  const normalizedSymbol = normalizeAndValidateSymbol(symbol);
  if (favorite !== undefined) {
    validateBoolean(favorite);
  }

  const database = await getReadyDatabase();
  let counter = 1;

  const result = await database.runAsync(
    `INSERT INTO favorite_assets (user_id, symbol, counter, favorite) VALUES (?, ?, ?, ?)`,
    userId,
    normalizedSymbol,
    counter,
    favorite === undefined ? 0 : favorite
  );

  const favoriteAsset = await database.getFirstAsync<FavoriteAsset>(
    `SELECT * FROM favorite_assets WHERE id = ?`,
    result.lastInsertRowId
  );

  if (!favoriteAsset) {
    throw new Error("Nie udało się dodać ulubionego aktywa");
  }

  return favoriteAsset;
}

/**
* Funkcja removeFavoriteAsset usuwa ulubione aktywo danego użytkownika z bazy danych.
* @param {number} userId - Identyfikator użytkownika, dla którego usuwane jest ulubione aktywo.
* @param {string} symbol - Symbol aktywa, które ma zostać usunięte.
* @returns {Promise<void>} - Zwraca obietnicę, która rozwiązuje się po zakończeniu operacji usuwania.
* @throws {Error} - Rzuca błąd, jeśli dane wejściowe są nieprawidłowe.
*/
export async function removeFavoriteAsset(
  userId: number,
  symbol: string
): Promise<void> {
  validateUserId(userId);
  const normalizedSymbol = normalizeAndValidateSymbol(symbol);

  const database = await getReadyDatabase();

  await database.runAsync(
    `DELETE FROM favorite_assets WHERE user_id = ? AND symbol = ?`,
    userId,
    normalizedSymbol
  );
}

/**
* Funkcja updateFavoriteAsset aktualizuje status ulubionego aktywa dla danego użytkownika w bazie danych.
* Działa jak przełącznik, umożliwiając użytkownikowi oznaczenie lub odznaczenie aktywa jako ulubionego.
* @param {number} userId - Identyfikator użytkownika, dla którego aktualizowane jest ulubione aktywo.
* @param {string} symbol - Symbol aktywa, które ma zostać zaktualizowane.
* @returns {Promise<void>} - Zwraca obietnicę, która rozwiązuje się po zakończeniu aktualizacji.
* @throws {Error} - Rzuca błąd, jeśli nie znaleziono ulubionego aktywa do aktualizacji lub jeśli dane wejściowe są nieprawidłowe.
* 
*/
export async function updateFavoriteAsset(
  userId: number,
  symbol: string,
): Promise<void> {
  validateUserId(userId);
  const normalizedSymbol = normalizeAndValidateSymbol(symbol);
  

  const database = await getReadyDatabase();

  const existingAsset = await getFavoriteAssets(userId);


  const currentAsset = existingAsset.find(
    (asset) => asset.symbol === normalizedSymbol
  );

  if (!currentAsset) {
    throw new Error("Nie znaleziono ulubionego aktywa do aktualizacji");
  }

  await database.runAsync(
    `UPDATE favorite_assets SET favorite = ? WHERE user_id = ? AND symbol = ?`,
    currentAsset.favorite === 1 ? 0 : 1,
    userId,
    normalizedSymbol
  );
}

/**
* Funkcja addCounterToFavoriteAsset zwiększa licznik (counter) dla ulubionego aktywa danego użytkownika w bazie danych.
* @param {number} userId - Identyfikator użytkownika, dla którego zwiększany jest licznik ulubionego aktywa.
* @param {string} symbol - Symbol aktywa, którego licznik ma zostać zwiększony.
* @returns {Promise<void>} - Zwraca obietnicę, która rozwiązuje się po zakończeniu aktualizacji licznika.
* @throws {Error} - Rzuca błąd, jeśli nie znaleziono ulubionego aktywa do aktualizacji lub jeśli dane wejściowe są nieprawidłowe.
*/
export async function addCounterToFavoriteAsset(
  userId: number,
  symbol: string
): Promise<void> {
  validateUserId(userId);
  const normalizedSymbol = normalizeAndValidateSymbol(symbol);

  const database = await getReadyDatabase();

  const existingAsset = await getFavoriteAssets(userId);
  const assetExists = existingAsset.some(
    (asset) => asset.symbol === normalizedSymbol
  );

  if (!assetExists) {
    throw new Error("Nie znaleziono ulubionego aktywa do aktualizacji");
  }

  await database.runAsync(
    `UPDATE favorite_assets SET counter = counter + 1 WHERE user_id = ? AND symbol = ?`,
    userId,
    normalizedSymbol
  );
}

export async function clearLocalDatabase(): Promise<void> {
  const database = await getReadyDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync("DELETE FROM saved_article");
    await database.runAsync("DELETE FROM article_source");
    await database.runAsync("DELETE FROM source");
    await database.runAsync("DELETE FROM article");
    await database.runAsync("DELETE FROM category_article");

    await database.runAsync("DELETE FROM portfolio_snapshots");
    await database.runAsync("DELETE FROM positions");
    await database.runAsync("DELETE FROM orders");
    await database.runAsync("DELETE FROM transactions");
    await database.runAsync("DELETE FROM category_assets");
    await database.runAsync("DELETE FROM wallet");

    await database.runAsync("DELETE FROM favorite_assets");
    await database.runAsync("DELETE FROM notification_settings");
    await database.runAsync("DELETE FROM settings");
    await database.runAsync("DELETE FROM custom_accent_colors");
    await database.runAsync("DELETE FROM users");
  });
}

///Uwaga: Funkcja clearLocalDatabase() usuwa wszystkie
// dane z lokalnej bazy danych, w tym transakcje, portfel i profil użytkownika.
// Po jej wywołaniu baza danych zostanie zresetowana do stanu początkowego,
// a saldo portfela zostanie ustawione na 10000. Używaj tej funkcji ostrożnie,
// ponieważ spowoduje to utratę wszystkich danych użytkownika.
// void clearLocalDatabase();

export async function deleteLocalDatabase(): Promise<void> {
  const database = await getDatabase();

  await database.closeAsync();
  await SQLite.deleteDatabaseAsync("invest-simulator.db");

  databasePromise = null;
  initializationPromise = null;
}

interface ArticleRow {
  id: number;
  slug: string;
  title: string;
  text: string;
  summary: string;
  read_minutes: number;
  language: "pl" | "en";
  author: string;
  category: string;
}

interface ArticleSourceRow extends ArticleSource {
  article_id: number;
  url: string | undefined;
}

/// Artykuły edukacyjne z tabel `article`, `category_article`, `article_source` i `source`.
export async function getEducationalArticles(): Promise<EducationalArticle[]> {
  const database = await getReadyDatabase();

  const rows = await database.getAllAsync<ArticleRow>(
    `SELECT a.id, a.slug, a.title, a.text, a.summary, a.read_minutes,
            a.language, a.author, c.category
     FROM article a
     JOIN category_article c ON c.id = a.category_id
     ORDER BY a.sort_order ASC, a.id ASC`,
  );
  const sources = await database.getAllAsync<ArticleSourceRow>(
    `SELECT l.article_id, s.author, s.title, s.publisher, s.year, s.url
     FROM article_source l
     JOIN source s ON s.id = l.source_id
     ORDER BY l.article_id ASC, l.position ASC`,
  );

  const sourcesByArticle = new Map<number, ArticleSource[]>();
  for (const { article_id, url, ...source } of sources) {
    const list = sourcesByArticle.get(article_id) ?? [];
    list.push(url ? { ...source, url } : source);
    sourcesByArticle.set(article_id, list);
  }

  return rows.map((row) => ({
    id: row.slug,
    title: row.title,
    summary: row.summary,
    content: row.text.split(ARTICLE_PARAGRAPH_SEPARATOR),
    readMinutes: row.read_minutes,
    language: row.language,
    author: row.author,
    category: row.category,
    sources: sourcesByArticle.get(row.id) ?? [],
  }));
}

/// Identyfikatory (slug) artykułów zapisanych przez użytkownika, od najnowszych.
export async function getSavedArticleSlugs(userId = 1): Promise<string[]> {
  validateUserId(userId);
  const database = await getReadyDatabase();

  const rows = await database.getAllAsync<{ slug: string }>(
    `SELECT a.slug
     FROM saved_article s
     JOIN article a ON a.id = s.saved_article_id
     WHERE s.user_id = ? AND a.slug IS NOT NULL
     ORDER BY s.rowid DESC`,
    userId,
  );
  return rows.map((row) => row.slug);
}

/// Dodaje lub usuwa artykuł z listy „do przeczytania później”.
export async function setArticleSaved(
  slug: string,
  saved: boolean,
  userId = 1,
): Promise<void> {
  validateUserId(userId);
  const database = await getReadyDatabase();

  if (saved) {
    const article = await database.getFirstAsync<{ id: number }>(
      "SELECT id FROM article WHERE slug = ?",
      slug,
    );
    if (!article) throw new Error("Nie znaleziono artykułu do zapisania");

    await database.runAsync(
      `INSERT OR IGNORE INTO saved_article (user_id, saved_article_id)
       VALUES (?, ?)`,
      userId,
      article.id,
    );
    return;
  }

  await database.runAsync(
    `DELETE FROM saved_article
     WHERE user_id = ?
       AND saved_article_id IN (SELECT id FROM article WHERE slug = ?)`,
    userId,
    slug,
  );
}
