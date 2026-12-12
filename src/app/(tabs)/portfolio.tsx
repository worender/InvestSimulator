/**
 * Ekran „Portfolio”: portfele, kategorie aktywów i handel.
 *
 * @module src/app/(tabs)/portfolio
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { BlurTargetView } from "expo-blur";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Reanimated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AddPortfolioSheet,
  type AddPortfolioInput,
} from "../../components/AddPortfolioSheet";
import { AssetCategoryCard } from "../../components/AssetCategoryCard";
import { ConfirmDialog } from "../../components/settings/ConfirmDialog";
import { InstrumentCard } from "../../components/InstrumentCard";
import { PanelHeader, PANEL_HEADER_HEIGHT } from "../../components/PanelHeader";
import { PendingOrdersSection } from "../../components/PendingOrdersSection";
import { PortfolioCashSheet } from "../../components/PortfolioCashSheet";
import { PortfolioCategoryModal } from "../../components/PortfolioCategoryModal";
import { PortfolioTransactionHistorySheet } from "../../components/PortfolioTransactionHistorySheet";
import { PortfolioMenu } from "../../components/PortfolioMenu";
import {
  PORTFOLIO_PILLARS,
  PortfolioPillarSheet,
  type PortfolioPillarKey,
} from "../../components/PortfolioPillarSheet";
import { Section } from "../../components/Section";
import { BalancePortfolioCard } from "../../components/BalancePortfolioCard";
import {
  createCategory,
  createWallet,
  deleteWallet,
  depositToWallet,
  MAX_WALLETS_PER_ACCOUNT,
  transferBetweenWallets,
  updateWallet,
  withdrawFromWallet,
} from "../../database/database";
import { cancelOrder } from "../../database/orders";
import { hapticWarning } from "../../haptics";
import { resolveMarketCategory } from "../../instrumentCategories";
import { NOTIFICATION_GROUPS, notify } from "../../notificationBus";
import { usePortfolios } from "../../portfolio/PortfolioProvider";
import type { PendingOrderItem, Portfolio } from "../../portfolio/types";
import { useTheme } from "../../theme";
import { useLayoutMode } from "../../useLayoutMode";
import { useResetOnPanelBlur } from "../../useResetOnPanelBlur";
import { useScrollAwareNavigation } from "../../useScrollAwareNavigation";

/**
 * Ekran „Portfolio”.
 *
 * Pokazuje wybrany portfel (`BalancePortfolioCard`; przycisk w nagłówku przełącza kolejne portfele po kolei)
 * i kafelki kategorii aktywów (`AssetCategoryCard`). Kafelek otwiera
 * `PortfolioCategoryModal` z pozycjami kategorii, a wybrana pozycja otwiera
 * `InstrumentCard`. Menu nagłówka udostępnia operacje gotówkowe oraz zarządzanie
 * portfelami.
 *
 * Dane pochodzą z bazy SQLite przez `PortfolioProvider`.
 *
 * @remarks
 * Ekran umożliwia przełączanie portfeli, tworzenie portfolio wraz z filarami,
 * zmianę nazwy i usuwanie portfolio po potwierdzeniu. Udostępnia też operacje
 * wpłaty, wypłaty i transferu oraz anulowanie zleceń oczekujących. Nie pozwala
 * usunąć ostatniego portfolio konta.
 */
export default function PortfolioScreen() {
  const { colors, activeAccount } = useTheme();
  const { bottom, top } = useSafeAreaInsets();
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const scrollNav = useScrollAwareNavigation();
  const { isDesktop, isWeb } = useLayoutMode();
  const {
    portfolios,
    activePortfolio,
    setActiveWalletId,
    reload,
  } = usePortfolios();

  const [portfolioMenuOpen, setPortfolioMenuOpen] = useState(false);
  const [pillarSheetOpen, setPillarSheetOpen] = useState(false);
  const [addPortfolioSheetOpen, setAddPortfolioSheetOpen] = useState(false);
  const [editingPortfolio, setEditingPortfolio] = useState<Portfolio | null>(
    null,
  );
  const [updatingPortfolio, setUpdatingPortfolio] = useState(false);
  const [portfolioToDelete, setPortfolioToDelete] = useState<Portfolio | null>(
    null,
  );
  const [creatingPortfolio, setCreatingPortfolio] = useState(false);
  const creatingPortfolioRef = useRef(false);
  const updatingPortfolioRef = useRef(false);
  const [cashSheetOpen, setCashSheetOpen] = useState(false);
  const [transactionHistoryOpen, setTransactionHistoryOpen] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(
    null,
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null,
  );
  const [selectedAsset, setSelectedAsset] = useState<{
    symbol: string;
    categoryId: number;
  } | null>(null);

  const rotation = useSharedValue(0);
  const rotationStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const activePillars = activePortfolio?.categories ?? [];
  const hasMultiplePortfolios = portfolios.length > 1;
  const isAddDisabled =
    portfolios.length >= MAX_WALLETS_PER_ACCOUNT || creatingPortfolio;
  const userId = activeAccount?.id ?? 1;

  const selectedCategory =
    activePortfolio?.categories.find(
      (category) => category.categoryId === selectedCategoryId,
    ) ?? null;

  const selectedAssetCategory =
    activePortfolio?.categories.find(
      (category) => category.categoryId === selectedAsset?.categoryId,
    ) ?? null;

  const selectedAssetItem =
    selectedAssetCategory?.items.find(
      (item) => item.symbol === selectedAsset?.symbol,
    ) ?? null;

  useResetOnPanelBlur(() => {
    setPortfolioMenuOpen(false);
    setPillarSheetOpen(false);
    setAddPortfolioSheetOpen(false);
    setEditingPortfolio(null);
    setPortfolioToDelete(null);
    setCashSheetOpen(false);
    setTransactionHistoryOpen(false);
    setSelectedCategoryId(null);
    setSelectedAsset(null);
  });

  /**
   * Przełącza widok na kolejny portfel i obraca ikonę przełączania.
   */
  const handleSwitchPortfolio = () => {
    if (!activePortfolio || portfolios.length < 2) return;

    const index = portfolios.findIndex(
      (portfolio) => portfolio.walletId === activePortfolio.walletId,
    );
    const next = portfolios[(index + 1) % portfolios.length];

    rotation.value = withTiming(rotation.value + 180, {
      duration: 350,
      easing: Easing.out(Easing.cubic),
    });
    setActiveWalletId(next.walletId);
    notify({
      variant: "info",
      title: "Zmieniono portfel",
      category: NOTIFICATION_GROUPS.portfolio,
      message: `Wyświetlany jest teraz ${next.name}.`,
    });
  };

  /**
   * Otwiera formularz nowego portfolio albo informuje o osiągniętym limicie.
   */
  const handleAddPortfolio = () => {
    if (isAddDisabled) {
      notify({
        variant: "info",
        title: "Limit osiągnięty",
        category: NOTIFICATION_GROUPS.portfolio,
        message: "Maksymalna liczba portfeli (5) została osiągnięta.",
      });
      return;
    }
    setAddPortfolioSheetOpen(true);
  };

  /**
   * Tworzy portfolio z wybranymi filarami, przełącza na nie i zgłasza wynik.
   *
   * @param input Nazwa, waluta i filary wprowadzone w formularzu.
   */
  const handleCreatePortfolio = async (input: AddPortfolioInput) => {
    if (creatingPortfolioRef.current) return;
    if (portfolios.length >= MAX_WALLETS_PER_ACCOUNT) {
      notify({
        variant: "info",
        title: "Limit osiągnięty",
        category: NOTIFICATION_GROUPS.portfolio,
        message: `Maksymalna liczba portfeli (${MAX_WALLETS_PER_ACCOUNT}) została osiągnięta.`,
      });
      return;
    }

    creatingPortfolioRef.current = true;
    setCreatingPortfolio(true);

    try {
      const wallet = await createWallet(userId, {
        name: input.name,
        currency: input.currency,
        balance: 0,
      });

      for (const key of input.pillars) {
        const option = PORTFOLIO_PILLARS.find((pillar) => pillar.key === key);
        if (option) {
          await createCategory(wallet.id, {
            name: option.title,
            kind: key,
          });
        }
      }

      await reload();
      setActiveWalletId(wallet.id);
      setAddPortfolioSheetOpen(false);
      notify({
        variant: "success",
        title: "Utworzono nowy portfel",
        category: NOTIFICATION_GROUPS.portfolio,
        message: `${wallet.name} jest gotowy do inwestowania.`,
      });
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się utworzyć portfela",
        category: NOTIFICATION_GROUPS.portfolio,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    } finally {
      creatingPortfolioRef.current = false;
      setCreatingPortfolio(false);
    }
  };

  /**
   * Zapisuje nową nazwę aktualnie edytowanego portfolio.
   *
   * @param input Dane formularza edycji; zapisywana jest wyłącznie nazwa.
   */
  const handleUpdatePortfolio = async (input: AddPortfolioInput) => {
    if (!editingPortfolio || updatingPortfolioRef.current) return;

    updatingPortfolioRef.current = true;
    setUpdatingPortfolio(true);
    try {
      await updateWallet(editingPortfolio.walletId, userId, {
        name: input.name,
      });
      await reload();
      setEditingPortfolio(null);
      notify({
        variant: "success",
        title: "Zaktualizowano portfolio",
        category: NOTIFICATION_GROUPS.portfolio,
        message: `Nazwa portfolio została zmieniona na ${input.name}.`,
      });
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się edytować portfolio",
        category: NOTIFICATION_GROUPS.portfolio,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    } finally {
      updatingPortfolioRef.current = false;
      setUpdatingPortfolio(false);
    }
  };

  /**
   * Usuwa portfolio wraz z jego danymi i wybiera inny portfel, jeśli trzeba.
   *
   * @param portfolio Portfolio wskazane do usunięcia.
   */
  const handleDeletePortfolio = async (portfolio: Portfolio) => {
    if (portfolios.length <= 1) {
      notify({
        variant: "error",
        title: "Nie można usunąć portfolio",
        category: NOTIFICATION_GROUPS.portfolio,
        message: "Konto musi mieć co najmniej jedno portfolio.",
      });
      return;
    }

    const remainingPortfolios = portfolios.filter(
      (item) => item.walletId !== portfolio.walletId,
    );
    const fallbackPortfolio = remainingPortfolios[0];

    try {
      await deleteWallet(portfolio.walletId, userId);
      await reload();
      if (
        activePortfolio?.walletId === portfolio.walletId &&
        fallbackPortfolio
      ) {
        setActiveWalletId(fallbackPortfolio.walletId);
      }
      notify({
        variant: "success",
        title: "Usunięto portfolio",
        category: NOTIFICATION_GROUPS.portfolio,
        message: `${portfolio.name} i jego dane zostały usunięte.`,
      });
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się usunąć portfolio",
        category: NOTIFICATION_GROUPS.portfolio,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    }
  };

  /**
   * Dodaje wybrany filar do aktualnego portfolio.
   *
   * @param key Klucz dodawanego filaru.
   */
  const handleAddPillar = async (key: PortfolioPillarKey) => {
    if (!activePortfolio) return;

    const option = PORTFOLIO_PILLARS.find((pillar) => pillar.key === key);
    if (!option) return;

    try {
      await createCategory(activePortfolio.walletId, {
        name: option.title,
        kind: key,
      });
      await reload();
      setPillarSheetOpen(false);
      notify({
        variant: "success",
        title: "Dodano filar",
        category: NOTIFICATION_GROUPS.portfolio,
        message: `${option.title} został dodany do portfela ${activePortfolio.name}.`,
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
    }
  };

  /**
   * Wykonuje wpłatę, wypłatę albo transfer dla aktualnego portfolio.
   *
   * @param input Szczegóły operacji gotówkowej.
   * @returns `true` po wykonaniu operacji albo `false`, gdy się nie powiedzie.
   */
  const handleCashOperation = async (input: {
    /** Rodzaj operacji gotówkowej. */
    operation: "deposit" | "withdraw" | "transfer";
    /** Kwota pobierana z portfolio źródłowego. */
    amount: number;
    /** Waluta kwoty podanej w formularzu. */
    sourceCurrency: string;
    /** Identyfikator portfolio odbiorcy transferu. */
    targetPortfolioId?: string;
    /** Kwota przeliczona do waluty portfolio odbiorcy. */
    targetAmount?: number;
  }): Promise<boolean> => {
    if (!activePortfolio) return false;

    try {
      if (input.operation === "deposit") {
        await depositToWallet(activePortfolio.walletId, userId, input.amount);
      } else if (input.operation === "withdraw") {
        await withdrawFromWallet(activePortfolio.walletId, userId, input.amount);
      } else {
        const target = portfolios.find(
          (portfolio) => portfolio.id === input.targetPortfolioId,
        );
        if (!target) throw new Error("Nie znaleziono portfela docelowego");
        await transferBetweenWallets(
          userId,
          activePortfolio.walletId,
          target.walletId,
          input.amount,
          input.targetAmount ?? 0,
        );
      }

      await reload();
      setCashSheetOpen(false);

      const operationLabel =
        input.operation === "deposit"
          ? "Wpłata"
          : input.operation === "withdraw"
            ? "Wypłata"
            : "Transfer";
      notify({
        variant: "success",
        title: `${operationLabel} wykonana`,
        category: NOTIFICATION_GROUPS.portfolio,
        message: `${activePortfolio.name}: operacja została zrealizowana.`,
      });
      return true;
    } catch (error) {
      notify({
        variant: "error",
        title: "Operacja nie została wykonana",
        category: NOTIFICATION_GROUPS.portfolio,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
      return false;
    }
  };

  /**
   * Anuluje zlecenie oczekujące i odświeża dane portfolio.
   *
   * @param order Zlecenie wskazane do anulowania.
   */
  const handleCancelOrder = async (order: PendingOrderItem) => {
    if (cancellingOrderId !== null) return;
    hapticWarning();
    setCancellingOrderId(order.id);
    try {
      await cancelOrder(order.id);
      await reload();
    } catch (error) {
      notify({
        variant: "error",
        title: "Nie udało się anulować zlecenia",
        category: NOTIFICATION_GROUPS.transactions,
        message:
          error instanceof Error
            ? error.message
            : "Spróbuj ponownie za chwilę.",
      });
    } finally {
      setCancellingOrderId(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <PanelHeader
        blurTarget={blurTargetRef}
        title="Portfolio"
        left={
          hasMultiplePortfolios ? (
            <Pressable
              onPress={handleSwitchPortfolio}
              accessibilityLabel="Zmień portfel"
              hitSlop={8}
              style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
            >
              <Reanimated.View style={rotationStyle}>
                <Ionicons name="sync-outline" size={22} color={colors.accent} />
              </Reanimated.View>
            </Pressable>
          ) : undefined
        }
        right={
          <Pressable
            onPress={() => setPortfolioMenuOpen((open) => !open)}
            accessibilityLabel="Akcje portfolio"
            accessibilityState={{ expanded: portfolioMenuOpen }}
            hitSlop={10}
            style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
          >
            <Ionicons
              name="ellipsis-horizontal"
              size={24}
              color={colors.accent}
            />
          </Pressable>
        }
      />

      <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
        <ScrollView
          style={{ backgroundColor: colors.background }}
          contentContainerStyle={[
            styles.content,
            isDesktop && styles.contentDesktop,
            {
              paddingBottom: 38 + bottom,
              paddingTop: top + PANEL_HEADER_HEIGHT + 8,
            },
          ]}
          showsVerticalScrollIndicator={isWeb}
          {...scrollNav}
        >
          {activePortfolio ? (
            <>
              <BalancePortfolioCard portfolio={activePortfolio} />

              <PendingOrdersSection
                orders={activePortfolio.pendingOrders}
                portfolioCurrency={activePortfolio.currency}
                cancellingOrderId={cancellingOrderId}
                onCancelOrder={handleCancelOrder}
              />

              <Section label="Filary portfela">
                <View style={styles.categoriesGrid}>
                  {activePillars.map((category) => (
                    <AssetCategoryCard
                      key={category.categoryId}
                      category={category}
                      currency={activePortfolio.currency}
                      onPress={() => setSelectedCategoryId(category.categoryId)}
                    />
                  ))}

                  {activePillars.length < 5 && (
                    <Pressable
                      onPress={() => setPillarSheetOpen(true)}
                      accessibilityLabel="Dodaj filar portfela"
                      style={({ pressed }) => [
                        styles.addCard,
                        {
                          borderColor: colors.accent + "99",
                          backgroundColor: colors.background,
                          transform: [{ scale: pressed ? 0.98 : 1 }],
                          opacity: pressed ? 0.92 : 1,
                        },
                      ]}
                    >
                      <View style={styles.addCardClip}>
                        <View style={styles.addCardContent}>
                          <View
                            style={[
                              styles.addCardButton,
                              {
                                backgroundColor: colors.background,
                                borderColor: colors.accent + "99",
                              },
                            ]}
                          >
                            <Ionicons
                              name="add"
                              size={24}
                              color={colors.accent}
                            />
                          </View>
                          <Text
                            style={[styles.addCardLabel, { color: colors.text }]}
                          >
                            Dodaj
                          </Text>
                        </View>
                      </View>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => setTransactionHistoryOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Otwórz historię transakcji portfela"
                    style={({ pressed }) => [
                      styles.addCard,
                      {
                        borderColor: colors.accent + "99",
                        backgroundColor: colors.background,
                        transform: [{ scale: pressed ? 0.98 : 1 }],
                        opacity: pressed ? 0.92 : 1,
                      },
                    ]}
                  >
                    <View style={styles.addCardClip}>
                      <View style={styles.addCardContent}>
                        <View
                          style={[
                            styles.addCardButton,
                            {
                              backgroundColor: colors.background,
                              borderColor: colors.accent + "99",
                            },
                          ]}
                        >
                          <Ionicons
                            name="receipt-outline"
                            size={21}
                            color={colors.accent}
                          />
                        </View>
                        <Text
                          style={[
                            styles.addCardLabel,
                            { color: colors.text, textAlign: "center" },
                          ]}
                          numberOfLines={2}
                        >
                          Historia transakcji
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                </View>
              </Section>
            </>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons
                name="wallet-outline"
                size={32}
                color={colors.textMuted}
              />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Brak portfela. Utwórz nowy portfel, aby rozpocząć inwestowanie.
              </Text>
            </View>
          )}
        </ScrollView>
      </BlurTargetView>

      {pillarSheetOpen && activePortfolio && (
        <PortfolioPillarSheet
          selectedKeys={activePillars.map((category) => category.kind)}
          onClose={() => setPillarSheetOpen(false)}
          onSelect={handleAddPillar}
        />
      )}

      {portfolioMenuOpen && activePortfolio && (
        <PortfolioMenu
          portfolioName={activePortfolio.name}
          canAddPortfolio={!isAddDisabled}
          canDeletePortfolio={portfolios.length > 1}
          onClose={() => setPortfolioMenuOpen(false)}
          onCashOperation={() => setCashSheetOpen(true)}
          onAddPortfolio={handleAddPortfolio}
          onEditPortfolio={() => setEditingPortfolio(activePortfolio)}
          onDeletePortfolio={() => setPortfolioToDelete(activePortfolio)}
        />
      )}

      {addPortfolioSheetOpen && (
        <AddPortfolioSheet
          onClose={() => setAddPortfolioSheetOpen(false)}
          onAdd={handleCreatePortfolio}
          submitting={creatingPortfolio}
        />
      )}

      {editingPortfolio && (
        <AddPortfolioSheet
          mode="edit"
          initialValues={{
            name: editingPortfolio.name,
            currency: editingPortfolio.currency,
            pillars: editingPortfolio.categories.map(
              (category) => category.kind,
            ),
          }}
          onClose={() => setEditingPortfolio(null)}
          onAdd={handleUpdatePortfolio}
          submitting={updatingPortfolio}
        />
      )}

      {portfolioToDelete && (
        <ConfirmDialog
          title="Usunąć portfolio?"
          message={`Portfolio ${portfolioToDelete.name}, jego pozycje i historia zostaną trwale usunięte. Tej operacji nie można cofnąć.`}
          confirmLabel="Usuń portfolio"
          icon="trash-outline"
          destructive
          onConfirm={() => {
            const portfolio = portfolioToDelete;
            setPortfolioToDelete(null);
            void handleDeletePortfolio(portfolio);
          }}
          onClose={() => setPortfolioToDelete(null)}
        />
      )}

      {cashSheetOpen && activePortfolio && (
        <PortfolioCashSheet
          portfolioId={activePortfolio.id}
          portfolioName={activePortfolio.name}
          portfolioCurrency={activePortfolio.currency}
          cashBalance={activePortfolio.cashBalance}
          portfolioTotalValue={activePortfolio.totalValue}
          portfolios={portfolios.map((portfolio) => ({
            id: portfolio.id,
            name: portfolio.name,
            currency: portfolio.currency,
            cashBalance: portfolio.cashBalance,
            totalValue: portfolio.totalValue,
          }))}
          onClose={() => setCashSheetOpen(false)}
          onConfirm={handleCashOperation}
        />
      )}

      {transactionHistoryOpen && activePortfolio && (
        <PortfolioTransactionHistorySheet
          walletId={activePortfolio.walletId}
          portfolioName={activePortfolio.name}
          portfolioCurrency={activePortfolio.currency}
          onClose={() => setTransactionHistoryOpen(false)}
        />
      )}

      {selectedCategory && activePortfolio && (
        <PortfolioCategoryModal
          portfolio={activePortfolio}
          category={selectedCategory}
          onClose={() => setSelectedCategoryId(null)}
          onOpenAsset={(asset) => {
            setSelectedCategoryId(null);
            setSelectedAsset({
              symbol: asset.symbol,
              categoryId: selectedCategory.categoryId,
            });
          }}
        />
      )}

      {selectedAssetItem && (
        <InstrumentCard
          instrument={{
            stock: selectedAssetItem.symbol,
            title: selectedAssetItem.name.toUpperCase(),
            currency: selectedAssetItem.currency,
            symbol: selectedAssetItem.symbol,
            exchange: selectedAssetItem.exchange,
            marketCategory: resolveMarketCategory({
              category: selectedAssetItem.category,
              symbol: selectedAssetItem.symbol,
              exchange: selectedAssetItem.exchange,
            }),
          }}
          onClose={() => {
            const categoryId = selectedAsset?.categoryId;
            setSelectedAsset(null);
            if (categoryId !== undefined) setSelectedCategoryId(categoryId);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  blurTarget: { flex: 1 },
  root: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16 },
  contentDesktop: {
    width: "100%",
    maxWidth: 1280,
    alignSelf: "center",
    paddingHorizontal: 32,
  },
  addCard: {
    width: "48%",
    borderRadius: 20,
    borderWidth: 1.2,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  addCardClip: {
    borderRadius: 20,
    overflow: "hidden",
  },
  addCardContent: {
    padding: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 110,
  },
  addCardButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  addCardLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  categoriesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 6,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
});
