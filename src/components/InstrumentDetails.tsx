/**
 * Dane finansowe instrumentu: hook pobierający dane, funkcje formatujące
 * i komponent z sekcjami danych.
 *
 * @module src/components/InstrumentDetails
 */

import { useEffect, useMemo, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import {
  buildFallbackFinancialData,
  enrichFinancialData,
  getCachedStockData,
  getStockData,
  StockFinancialData,
} from "../api/marketService";
import {
  BOND_CURRENCY,
  BOND_NOMINAL_VALUE,
  getBondEarlyRedemptionFeeLabel,
  getBondMaturityLabel,
  getBondRateLabel,
  getTreasuryBond,
} from "../bonds";
import {
  convertForDisplay,
  displaySymbol,
  useDisplayCurrency,
} from "../displayCurrency";
import {
  getMarketDetailTemplate,
  type InstrumentMarketCategory,
  type MarketDetailField,
} from "../instrumentCategories";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";
import { useInstrumentQuote } from "../quotes";
import { useTheme } from "../theme";
import { Section } from "./Section";
import { Skeleton } from "./Skeleton";

/**
 * Formatuje kwotę w walucie wyświetlania wybranej w ustawieniach (2 miejsca po przecinku).
 *
 * Korzysta z globalnego stanu walut, więc nie odświeża komponentu po zmianie
 * ustawień — w komponentach lepiej użyć {@link useDisplayCurrency}.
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
 * @param value Wartość w procentach (np. `12.5` dla 12,5%).
 * @returns Np. `"12.50%"` (kropka dziesiętna); `"-"`, gdy brak wartości.
 */
export const formatPercent = (value?: number): string => {
  if (value === undefined) return "-";
  return `${value.toFixed(2)}%`;
};

/**
 * Formatuje datę po polsku z pełną nazwą miesiąca.
 *
 * @param dateString Data w formacie zrozumiałym dla `new Date()` (np. ISO 8601).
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
 * Formatuje liczbę po polsku (separator tysięcy, domyślna liczba miejsc po przecinku).
 *
 * @param value Liczba.
 * @returns Np. `"1 234 567"`; `"-"`, gdy brak wartości.
 */
export const formatNumber = (value?: number): string => {
  if (value === undefined || value === null) return "-";
  return value.toLocaleString("pl-PL");
};

/**
 * Formatuje wskaźnik (np. P/E) po polsku z dwoma miejscami po przecinku.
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

/** Instrument, dla którego pobierane są dane finansowe. */
type InstrumentRef = {
  /** Symbol instrumentu. */
  stock: string;
  /** Giełda notowań. */
  exchange: string;
  /** Waluta notowań (używana przy danych zastępczych). */
  currency: string;
  /** Dane już dostępne (np. z listy rynku) — pomijają pierwsze pobranie. */
  financialData?: StockFinancialData;
};

/**
 * Pobiera i uzupełnia dane finansowe instrumentu (wspólne dla modala na mobile i panelu na desktopie).
 *
 * Kroki:
 * 1. Gdy dane są już dostępne (`propFinancialData` lub `instrument.financialData`), są pokazywane od razu;
 *    w przeciwnym razie są pobierane przez `getStockData`.
 * 2. Dane są uzupełniane przez `enrichFinancialData` (wskaźniki, dywidendy itd.).
 * 3. Gdy nic nie udało się pobrać, używane są dane zastępcze (`buildFallbackFinancialData`),
 *    a gdy i to zawiedzie — pokazywane jest powiadomienie „Brak danych finansowych”.
 *
 * Przy zmianie instrumentu dane poprzedniego nie są pokazywane.
 *
 * @param instrument Instrument.
 * @param propFinancialData Dane przekazane z zewnątrz (mają pierwszeństwo przed `instrument.financialData`).
 * @param refreshKey Zmiana wartości wymusza ponowne pobranie danych.
 * @returns Obiekt `{ financialData, loading }`.
 */
export function useInstrumentFinancialData(
  instrument: InstrumentRef,
  propFinancialData?: StockFinancialData,
  refreshKey = 0,
) {
  const initial = propFinancialData ?? instrument.financialData;
  const [financialData, setFinancialData] = useState<StockFinancialData | null>(
    initial ?? null,
  );
  const [loading, setLoading] = useState<boolean>(
    Boolean(instrument.stock) && !initial,
  );

  useEffect(() => {
    if (!instrument.stock) return;

    let isMounted = true;

    const loadData = async () => {
      let current: StockFinancialData | null | undefined =
        propFinancialData ??
        instrument.financialData ??
        getCachedStockData(instrument.stock, instrument.exchange);
      setFinancialData(current ?? null);
      if (!current) {
        setLoading(true);
      }

      const refreshed = await getStockData(
        instrument.stock,
        instrument.exchange,
        { forceRefresh: true },
      );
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

    loadData();

    return () => {
      isMounted = false;
    };
  }, [
    instrument.stock,
    instrument.exchange,
    instrument.currency,
    propFinancialData,
    instrument.financialData,
    refreshKey,
  ]);

  const liveQuote = useInstrumentQuote(instrument.stock, instrument.exchange);

  const mergedFinancialData = useMemo(() => {
    if (!financialData || !liveQuote || liveQuote.price <= 0) {
      return financialData;
    }
    return {
      ...financialData,
      price: liveQuote.price,
      change: liveQuote.change,
      changePercent: liveQuote.changePercent,
      currency: liveQuote.currency || financialData.currency,
    };
  }, [financialData, liveQuote]);

  return { financialData: mergedFinancialData, loading };
}

/** Właściwości wiersza danych `DataItem`. */
interface DataItemProps {
  /** Etykieta (po lewej). */
  label: string;
  /** Wartość (po prawej). */
  value: string;
  /** Opcjonalna wartość podrzędna pod wartością. */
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
 * Właściwości {@link InstrumentDetails}.
 * @inline
 */
type InstrumentDetailsProps = {
  /** Dane finansowe (zwykle z {@link useInstrumentFinancialData}); `null` — brak danych. */
  financialData: StockFinancialData | null;
  /** Pokazuje szkielety w trakcie ładowania. */
  loading: boolean;
  /** Na desktopie sekcje układają się w siatkę kolumn zamiast jednej długiej listy. */
  grid?: boolean;
  // Kategoria decyduje o doborze szablonu pól (akcje, ETF, obligacje, CFD, krypto)
  category?: InstrumentMarketCategory;
};

/**
 * Sekcje ze zwrotem i danymi finansowymi instrumentu (pod wykresem w modalu lub w panelu na desktopie).
 *
 * Sekcje: „Zwrot” (przełącznik 1 rok / 3 lata / 5 lat), „Dane rynkowe”,
 * „Wskaźniki wyceny”, „Dywidendy”, „Wycena i akcje”, „Wyniki historyczne”
 * i „Dane dodatkowe”. Kwoty odświeżają się na żywo po zmianie ustawień walut.
 *
 * @param props Właściwości komponentu.
 */
export function InstrumentDetails({
  financialData,
  loading,
  grid = false,
  category = "stocks",
}: InstrumentDetailsProps) {
  const theme = useTheme();
  const display = useDisplayCurrency();
  // Wersja formatowania powiązana z bieżącymi ustawieniami waluty (odświeża się na żywo)
  const formatCurrency = (value?: number, currencyCode?: string): string => {
    if (value === undefined || currencyCode === undefined) return "-";
    const converted = display.convertForDisplay(value, currencyCode);
    const symbol = display.displaySymbol(currencyCode);
    return `${converted.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`;
  };

  const cell = grid ? styles.gridCell : undefined;
  const bond = getTreasuryBond(financialData?.symbol);
  const template = getMarketDetailTemplate(category);

  /**
   * Formatuje jedno pole szablonu. Zwraca null, gdy nie ma sensownej wartości.
   * @param field Pole do sformatowania
   * @returns Sformatowana wartość lub null
   */
  const formatField = (
    field: MarketDetailField,
  ): { value: string; subValue?: string } | null => {
    if (!financialData) return null;
    const raw = financialData[field.key];

    if (raw === undefined || raw === null) return null;

    if (typeof raw === "string") {
      if (raw.trim().length === 0) return null;
      if (field.format === "split") {
        return {
          value: `${raw}x`,
          subValue: financialData.lastSplitDate
            ? formatDate(financialData.lastSplitDate)
            : undefined,
        };
      }
      if (field.format === "date") {
        return { value: formatDate(raw) };
      }
      return { value: raw };
    }

    if (typeof raw !== "number" || !Number.isFinite(raw)) return null;

    const zeroIsMissing =
      field.zeroIsMissing ??
      (field.format !== "change" &&
        field.format !== "changePercent" &&
        field.key !== "price");
    if (raw === 0 && zeroIsMissing) return null;

    switch (field.format) {
      case "currency":
        return { value: formatCurrency(raw, financialData.currency) };
      case "change":
        return {
          value:
            raw >= 0
              ? `+${formatCurrency(raw, financialData.currency)}`
              : formatCurrency(raw, financialData.currency),
        };
      case "changePercent":
        return {
          value: raw >= 0 ? `+${formatPercent(raw)}` : formatPercent(raw),
        };
      case "percent":
        return { value: formatPercent(raw) };
      case "ratio":
        return { value: formatRatio(raw) };
      case "number":
        return { value: formatNumber(raw) };
      case "date":
        return { value: formatDate(String(raw)) };
      case "split":
        return { value: `${raw}x` };
      default:
        return { value: String(raw) };
    }
  };

  return (
    <>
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

      {financialData?.isHistorical && (
        <View
          style={[
            styles.historicalDataNotice,
            {
              backgroundColor: theme.colors.warning + "18",
              borderRadius: theme.radius.md,
              gap: theme.spacing.sm,
              marginTop: theme.spacing.sm,
              padding: theme.spacing.sm,
            },
          ]}
        >
          <Ionicons
            name="time-outline"
            size={16}
            color={theme.colors.warning}
          />
          <Text
            style={[
              styles.historicalDataNoticeText,
              { color: theme.colors.warning, fontSize: theme.fontSize.sm },
            ]}
          >
            Nie udało się pobrać aktualnych danych. Wyświetlane wartości są
            historyczne i mają charakter poglądowy.
          </Text>
        </View>
      )}

      {bond && (
        <View style={grid && styles.grid}>
          <View style={cell}>
            <Section label="Parametry obligacji">
              <DataItem
                label="Cena emisyjna"
                value={formatCurrency(BOND_NOMINAL_VALUE, BOND_CURRENCY)}
              />
              <DataItem label="Oprocentowanie" value={getBondRateLabel(bond)} />
              <DataItem
                label="Okres zapadalności"
                value={getBondMaturityLabel(bond)}
              />
              <DataItem label="Kapitalizacja" value={bond.capitalization} />
              <DataItem label="Wypłata odsetek" value={bond.interestPayment} />
              <DataItem
                label="Opłata przedterminowa"
                value={getBondEarlyRedemptionFeeLabel(bond)}
                divider={false}
              />
            </Section>
          </View>
          <View style={cell}>
            <Section label="Pytania i odpowiedzi">
              {bond.qa.map((item, index) => (
                <View
                  key={item.question}
                  style={[
                    styles.qaItem,
                    index < bond.qa.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.colors.borderGlass,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.qaQuestion,
                      { color: theme.colors.text, fontSize: theme.fontSize.sm },
                    ]}
                  >
                    {item.question}
                  </Text>
                  <Text
                    style={[
                      styles.qaAnswer,
                      {
                        color: theme.colors.textMuted,
                        fontSize: theme.fontSize.xs,
                      },
                    ]}
                  >
                    {item.answer}
                  </Text>
                </View>
              ))}
            </Section>
          </View>
        </View>
      )}

      {!bond && financialData && (
        <View style={grid && styles.grid}>
          {template.map((section) => {
            const rows = section.fields
              .map((field) => ({ field, formatted: formatField(field) }))
              .filter(
                (
                  row,
                ): row is {
                  field: MarketDetailField;
                  formatted: { value: string; subValue?: string };
                } => row.formatted !== null,
              );

            if (rows.length === 0) return null;

            return (
              <View key={section.key} style={cell}>
                <Section label={section.label}>
                  {rows.map((row, index) => (
                    <DataItem
                      key={row.field.key}
                      label={row.field.label}
                      value={row.formatted.value}
                      subValue={row.formatted.subValue}
                      divider={index < rows.length - 1}
                    />
                  ))}
                </Section>
              </View>
            );
          })}
        </View>
      )}

      <Text
        style={[
          styles.footerNote,
          {
            color: theme.colors.textMuted,
            fontSize: theme.fontSize.xs,
            marginTop: theme.spacing.lg,
          },
        ]}
      >
        Dane edukacyjne · mogą być opóźnione
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  skeletonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
  },
  footerNote: {
    textAlign: "center",
  },
  historicalDataNotice: {
    flexDirection: "row",
    alignItems: "center",
  },
  historicalDataNoticeText: {
    flex: 1,
    lineHeight: 18,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 40,
  },
  gridCell: {
    flexGrow: 1,
    flexBasis: 300,
  },
  qaItem: {
    paddingVertical: 14,
    gap: 6,
  },
  qaQuestion: {
    fontWeight: "600",
  },
  qaAnswer: {
    lineHeight: 18,
  },
});
