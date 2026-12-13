/**
 * Typy widoku portfela używane przez UI. Budowane w `PortfolioProvider` z
 * wierszy bazy danych (pozycje, transakcje, zlecenia) i bieżących notowań.
 * Kwoty pozycji są w walucie instrumentu, a sumy portfela i kategorii — w
 * walucie portfela.
 *
 * @module src/portfolio/types
 */
/** Filar portfela (rodzaj aktywów); wyznacza dźwignię, finansowanie i wygląd kategorii. */
export type PortfolioPillarKey = "stocks" | "bonds" | "cfd" | "crypto" | "etf";

/** Klucz kategorii aktywów: filar albo jego wariant (krypto-CFD, fundusze ETF). */
export type AssetCategoryKey =
  | PortfolioPillarKey
  | "cfd_crypto"
  | "etf_funds";

/** Pojedyncza transakcja kupna lub sprzedaży w historii pozycji. */
export interface TransactionHistoryItem {
  id: string;
  date: string;
  type: "BUY" | "SELL";
  quantity: number;
  price: number;
  total: number;
  /** Dźwignia transakcji (brak = 1). */
  leverage?: number;
  /** Koszt finansowania naliczony dla pożyczonej części. */
  financingCost?: number;
}

/** Otwarta partia aktywa wraz z danymi potrzebnymi do jej indywidualnej likwidacji. */
export interface OpenPositionHistoryItem extends TransactionHistoryItem {
  /** Dźwignia zastosowana dla tej partii. */
  leverage: number;
  /** Naliczony koszt finansowania tej partii. */
  financingCost: number;
  /** Identyfikator partii w bazie danych. */
  positionId: number;
  /** Czas otwarcia pozycji w milisekundach od epoki Unix. */
  openedAt: number;
  /** Cena rynkowa, przy której pozycja osiąga próg likwidacji. */
  liquidationPrice: number;
  /** Czy aktualna cena przekroczyła próg likwidacji. */
  needsLiquidation: boolean;
}

/** Zlecenie oczekujące na realizację (np. do otwarcia sesji). */
export interface PendingOrderItem {
  id: number;
  type: "BUY" | "SELL";
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  quantity: number;
  /** Cena z chwili złożenia zlecenia. */
  referencePrice: number;
  /** Dopuszczalne odchylenie ceny przy realizacji (%). */
  tolerancePercent: number;
  /** Planowany czas realizacji (ms od epoki). */
  scheduledAt: number;
  createdAt: number;
  /** Gotówka zablokowana pod zlecenie (w walucie portfela). */
  reservedAmount: number;
  /** Pozycja zamykana przez oczekujące zlecenie sprzedaży. */
  positionId?: number;
}

/** Otwarta pozycja na jednym instrumencie — zagregowane loty z jednej kategorii. */
export interface PortfolioAssetItem {
  id: string;
  symbol: string;
  name: string;
  exchange: string;
  category: AssetCategoryKey;
  currency: string;
  /** Łączna liczba posiadanych jednostek. */
  ownedQuantity: number;
  /** Średnia dźwignia ważona wartością lotów (1 = bez dźwigni). */
  leverage: number;
  /** Wkład własny (depozyt) pozycji. */
  marginValue: number;
  /** Koszt finansowania naliczony do teraz. */
  financingCost: number;
  /** Szacowana cena likwidacji; 0 bez dźwigni. */
  liquidationPrice: number;
  /** Czy pozycję trzeba zlikwidować (tylko przy żywym notowaniu). */
  needsLiquidation: boolean;
  /** Średnia cena zakupu otwartych lotów. */
  averageBuyPrice: number;
  /** Bieżąca cena; dla obligacji — wartość z narosłymi odsetkami. */
  currentPrice: number;
  /** Kapitał pozycji: depozyt + zysk (nie mniej niż 0). */
  totalValue: number;
  profitCurrency: number;
  /** Zysk w % względem depozytu. */
  profitPercent: number;
  /** Data zakupu najstarszej otwartej partii. */
  firstPurchasedDate: string;
  /** Czas otwarcia najstarszego lotu (ms). */
  firstPurchasedAt: number;
  /** Od kiedy sprawdzać historię cen pod kątem likwidacji: najstarszy lot z dźwignią, w innym razie najstarszy lot. */
  liquidationCheckStart: number;
  /** Stopy zwrotu w okresach (%). */
  returns: {
    oneMonth: number;
    threeMonths: number;
    oneYear: number;
    threeYears?: number;
    fiveYears?: number;
  };
  description: string;
  assetClassInfo: string;
  riskLevel: "Niski" | "Umiarkowany" | "Wysoki" | "Bardzo wysoki";
  purchaseHistory: OpenPositionHistoryItem[];
  salesHistory: TransactionHistoryItem[];
}

/** Kategoria portfela (wiersz `categories`) z pozycjami i sumami w walucie portfela. */
export interface PortfolioCategory {
  id: AssetCategoryKey;
  /** Identyfikator kategorii w bazie. */
  categoryId: number;
  kind: PortfolioPillarKey;
  title: string;
  subtitle: string;
  pastelBgLight: string;
  pastelBgDark: string;
  accentColor: string;
  totalValue: number;
  profitCurrency: number;
  profitPercent: number;
  items: PortfolioAssetItem[];
}

/** Pełny widok portfela (wiersz `wallets`) z kategoriami i zleceniami. */
export interface Portfolio {
  id: string;
  walletId: number;
  name: string;
  currency: string;
  currencySymbol: string;
  cashBalance: number;
  /** Gotówka zablokowana pod zlecenia oczekujące. */
  reservedCash: number;
  /** Suma kapitału wszystkich pozycji. */
  assetsValue: number;
  /** Wolna gotówka + gotówka zarezerwowana + wartość aktywów. */
  totalValue: number;
  profitCurrency: number;
  profitPercent: number;
  categories: PortfolioCategory[];
  pendingOrders: PendingOrderItem[];
}

/** Instrument przekazywany do panelu transakcji. */
export interface TradeInstrument {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  changePercent: number;
  isMarketOpen: boolean;
  /** Etykieta kategorii do wyświetlenia. */
  categoryLabel: string;
  pillarKey: PortfolioPillarKey;
  quoteType?: string;
  /** Informacja o godzinach otwarcia, pokazywana gdy rynek jest zamknięty. */
  marketOpenTimeInfo?: string;
}
