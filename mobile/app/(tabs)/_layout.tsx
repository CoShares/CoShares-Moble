import { Redirect, Tabs } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { restoreSession } from "@/auth/session";
import { colors } from "@/theme/tokens";

export default function TabsLayout() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  useEffect(() => { restoreSession().then(user => setAuthorized(Boolean(user))); }, []);
  if (authorized === null) return <View style={styles.loading}><ActivityIndicator accessibilityLabel="Checking secure session" color={colors.olive} /></View>;
  if (!authorized) return <Redirect href="/" />;
  return <Tabs screenOptions={{ tabBarActiveTintColor: colors.olive, headerStyle: { backgroundColor: colors.cream }, sceneStyle: { backgroundColor: colors.cream } }}><Tabs.Screen name="index" options={{ title: "Dashboard" }} /><Tabs.Screen name="social" options={{ title: "Social" }} /><Tabs.Screen name="settings" options={{ title: "Settings" }} /></Tabs>;
}
const styles = StyleSheet.create({ loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.cream } });

