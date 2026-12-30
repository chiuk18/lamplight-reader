import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAppFonts } from "../lib/fonts";
import { AppProvider, useApp } from "../lib/store";
import { useColors } from "../theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready: appReady, resolvedTheme } = useApp();
  const fonts = useAppFonts();
  const ready = appReady && fonts;
  const c = useColors();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  const navTheme = resolvedTheme === "dark" ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={c.isDark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "slide_from_right" }}>
        <Stack.Screen name="consent" options={{ presentation: "modal" }} />
        <Stack.Screen name="legal" options={{ presentation: "modal" }} />
        <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}
