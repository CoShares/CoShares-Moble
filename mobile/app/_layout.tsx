import { Stack } from "expo-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { queryClient } from "@/query/client";
import { colors } from "@/theme/tokens";
export default function RootLayout() { return <SafeAreaProvider><QueryClientProvider client={queryClient}><Stack screenOptions={{ headerStyle: { backgroundColor: colors.cream }, headerTintColor: colors.forest }}><Stack.Screen name="index" options={{ headerShown: false }} /><Stack.Screen name="mfa" options={{ title: "Secure verification", headerBackVisible: false }} /><Stack.Screen name="(tabs)" options={{ headerShown: false }} /><Stack.Screen name="environment/[environment]/[environmentId]" options={{ title: "Workspace" }} /></Stack></QueryClientProvider></SafeAreaProvider>; }

