import React, { useEffect, useMemo } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
import { DarkTheme, NavigationContainer } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore } from "@/store/authStore";
import { useLibraryStore } from "@/store/libraryStore";
import { useThemeColors } from "@/store/settingsStore";
import { subscribeAuthDeepLinks } from "@/services/authDeepLink";
import { initWidgetBridge } from "@/services/widgetBridge";
import { getNetworkSnapshot } from "@/services/network";
import { flushPendingNavigation, navigationRef } from "@/navigation/navigationRef";
import { LoginScreen } from "@/screens/LoginScreen";
import { RootNavigator } from "@/navigation/RootNavigator";

function AppContent() {
  const c = useThemeColors();
  const initialized = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const guestMode = useAuthStore((s) => s.guestMode);
  const initialize = useAuthStore((s) => s.initialize);

  const navTheme = useMemo(
    () => ({
      ...DarkTheme,
      colors: {
        ...DarkTheme.colors,
        primary: c.accentPrimary,
        background: c.bgCanvas,
        card: c.bgPrimary,
        text: c.textPrimary,
        border: c.borderPrimary,
        notification: c.accentPrimary,
      },
    }),
    [c],
  );

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    return subscribeAuthDeepLinks();
  }, []);

  useEffect(() => {
    return initWidgetBridge();
  }, []);

  useEffect(() => {
    void getNetworkSnapshot(true);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void getNetworkSnapshot(true);
        if (useAuthStore.getState().user) {
          void useLibraryStore.getState().refresh(false);
        }
      }
    });
    return () => sub.remove();
  }, []);

  if (!initialized) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.bgCanvas,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color={c.accentPrimary} />
      </View>
    );
  }

  if (!user && !guestMode) {
    return <LoginScreen />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      onReady={flushPendingNavigation}
    >
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AppContent />
    </SafeAreaProvider>
  );
}
