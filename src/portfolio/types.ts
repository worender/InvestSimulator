export type PortfolioPillarKey = "stocks" | "bonds" | "cfd" | "crypto" | "etf";

export type AssetCategoryKey =
  | PortfolioPillarKey
  | "cfd_crypto"
  | "etf_funds";

export interface TransactionHistoryItem {
  id: string;
  date: string;
  type: "BUY" | "SELL";
  quantity: number;
  price: number;
  total: number;
  leverage?: number;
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

export interface PendingOrderItem {
  id: number;
  type: "BUY" | "SELL";
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  quantity: number;
  referencePrice: number;
  tolerancePercent: number;
  scheduledAt: number;
  createdAt: number;
  reservedAmount: number;
  /** Pozycja zamykana przez oczekujące zlecenie sprzedaży. */
  positionId?: number;
}

export interface PortfolioAssetItem {
  id: string;
  symbol: string;
  name: string;
  exchange: string;
  category: AssetCategoryKey;
  currency: string;
  ownedQuantity: number;
  leverage: number;
  marginValue: number;
  financingCost: number;
  liquidationPrice: number;
  needsLiquidation: boolean;
  averageBuyPrice: number;
  currentPrice: number;
  totalValue: number;
  profitCurrency: number;
  profitPercent: number;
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

export interface PortfolioCategory {
  id: AssetCategoryKey;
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

export interface Portfolio {
  id: string;
  walletId: number;
  name: string;
  currency: string;
  currencySymbol: string;
  cashBalance: number;
  reservedCash: number;
  assetsValue: number;
  totalValue: number;
  profitCurrency: number;
  profitPercent: number;
  categories: PortfolioCategory[];
  pendingOrders: PendingOrderItem[];
}

export interface TradeInstrument {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  changePercent: number;
  isMarketOpen: boolean;
  categoryLabel: string;
  pillarKey: PortfolioPillarKey;
  quoteType?: string;
  marketOpenTimeInfo?: string;
}
