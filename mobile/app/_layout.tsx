import { Stack } from "expo-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { queryClient } from "@/query/client";
import {QueryLifecycle} from "@/query/QueryLifecycle";
import {AppSecurityProvider} from "@/security/AppSecurityProvider";
import {NotificationProvider} from "@/notifications/NotificationProvider";
import { colors } from "@/theme/tokens";
export default function RootLayout() { return <SafeAreaProvider><QueryClientProvider client={queryClient}><AppSecurityProvider><NotificationProvider><QueryLifecycle/><Stack screenOptions={{ headerStyle: { backgroundColor: colors.cream }, headerTintColor: colors.forest }}><Stack.Screen name="index" options={{ headerShown: false }} /><Stack.Screen name="welcome" options={{ headerShown: false }} /><Stack.Screen name="(tabs)" options={{ headerShown: false }} /><Stack.Screen name="notifications" options={{ headerShown: false }} /><Stack.Screen name="billing" options={{ headerShown: false }} /><Stack.Screen name="solo" options={{ headerShown: false }} /><Stack.Screen name="social/[contentId]" options={{ headerShown: false }} /><Stack.Screen name="explore/[destination]" options={{ headerShown: false }} /><Stack.Screen name="environment/club/[environmentId]" options={{ headerShown: false }} /><Stack.Screen name="environment/circle/[environmentId]" options={{ headerShown: false }} /><Stack.Screen name="environment/community/index" options={{ headerShown: false }} /><Stack.Screen name="environment/community/[environmentId]" options={{ headerShown: false }} /><Stack.Screen name="environment/organization/[environmentId]" options={{ headerShown: false }} /><Stack.Screen name="environment/[environment]/[environmentId]" options={{ title: "Workspace" }} /></Stack></NotificationProvider></AppSecurityProvider></QueryClientProvider></SafeAreaProvider>; }

