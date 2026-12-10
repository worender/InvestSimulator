/**
 * Główny układ aplikacji (Expo Router): dostawcy kontekstów i stos ekranów.
 *
 * Kolejność dostawców (od zewnątrz): `GestureHandlerRootView` → `ThemeProvider`
 * → `WatchlistProvider` → `SavedArticlesProvider` → `InteractionLockProvider`
 * → `NavigationVisibilityProvider` → `NotificationProvider`. Import
 * `webIsolation` wymusza izolację strony na webie (wymaganą przez `expo-sqlite`).
 *
 * @module src/app/_layout
 */

import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { preloadMarketData } from "../api/marketService";
import { LoadingScreen } from "../components/LoadingScreen";
import { LoginScreen } from "../components/settings/LoginScreen";
import { InteractionLockProvider } from "../interactionLock";
import { NavigationVisibilityProvider } from "../navigationVisibility";
import { NotificationProvider } from "../notifications";
import { SavedArticlesProvider } from "../savedArticles";
import { ThemeProvider, useTheme } from "../theme";
import { WatchlistProvider } from "../watchlist";
import { WebGlobalStyles } from "../WebGlobalStyles";
import { PortfolioProvider } from "../portfolio/PortfolioProvider";
import "../webIsolation";

/**
 * Zawartość aplikacji wewnątrz dostawców.
 *
 * Zalogowany użytkownik widzi stos ekranów z zakładkami `(tabs)`, a niezalogowany
 * — `LoginScreen`. Po zalogowaniu wstępnie pobiera dane rynkowe
 * (`preloadMarketData`). Pasek stanu dopasowuje się do motywu, a zmiana
 * rozmiaru czcionki przebudowuje stos (`key`), żeby nowe style objęły wszystkie ekrany.
 */
function AppStack() {
  const {
    mode,
    colors,
    loggedIn,
    authReady,
    fontSizePreference,
    activeAccount,
    accountLoadingPromises,
    clearAccountLoadingPromises,
  } = useTheme();
  const [loadingPromises, setLoadingPromises] = useState<
    readonly Promise<unknown>[]
  >([]);
  const hasPreloadedRef = useRef(false);

  useEffect(() => {
    if (authReady && loggedIn && !hasPreloadedRef.current) {
      hasPreloadedRef.current = true;
      setLoadingPromises([preloadMarketData()]);
    }
  }, [authReady, loggedIn]);

  const finishLoading = useCallback(() => {
    setLoadingPromises([]);
  }, []);

  if (!authReady) {
    return (
      <>
        <StatusBar style={mode === "dark" ? "light" : "dark"} />
        <WebGlobalStyles />
        <View style={{ flex: 1, backgroundColor: colors.background }} />
      </>
    );
  }

  return (
    <>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <WebGlobalStyles />
      {loggedIn ? (
        <Stack
          key={`app-${fontSizePreference}-${activeAccount?.id ?? "none"}`}
          screenOptions={{
            gestureEnabled: true,
            fullScreenGestureEnabled: true,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
      ) : (
        <LoginScreen />
      )}
      {loadingPromises.length > 0 && (
        <View style={styles.loadingOverlay}>
          <LoadingScreen
            promises={loadingPromises}
            onFinished={finishLoading}
            timeoutMs={3_000}
          />
        </View>
      )}
      {/* switchAccount umieszcza tu operacje pobierania danych nowego konta.
          Po ich zakończeniu lub po 5 s ekran odtwarza animację końcową,
          a callback czyści listę tych operacji. */}
      {accountLoadingPromises.length > 0 && (
        <View style={styles.loadingOverlay}>
          <LoadingScreen
            promises={accountLoadingPromises}
            onFinished={clearAccountLoadingPromises}
            timeoutMs={5_000}
            finishDurationMs={1_000}
          />
        </View>
      )}
    </>
  );
}


/**
 * Główny układ: owija aplikację we wszystkie dostawcy kontekstów.
 */
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <PortfolioProvider>
          <WatchlistProvider>
            <SavedArticlesProvider>
              <InteractionLockProvider>
                <NavigationVisibilityProvider>
                  <NotificationProvider>
                    <AppStack />
                  </NotificationProvider>
                </NavigationVisibilityProvider>
              </InteractionLockProvider>
            </SavedArticlesProvider>
          </WatchlistProvider>
        </PortfolioProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}



const styles = StyleSheet.create({
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000,
  },
});
