import { Redirect, Tabs } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { cosharesApi as mobileApi } from "@/services/api";
import { restoreSession, subscribeToSession } from "@/services/auth";
import { canEnterPlatformAdmin } from "@/auth/platform-access";
import { TabGlyph } from "@/components/navigation/TabGlyph";
import { colors } from "@/theme/tokens";

export default function TabsLayout() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [sessionError, setSessionError] = useState(false);
  const checkSession = () => {
    setSessionError(false);
    setAuthorized(null);
    void restoreSession()
      .then(user => setAuthorized(Boolean(user)))
      .catch(() => setSessionError(true));
  };
  useEffect(() => {
    const unsubscribe = subscribeToSession(setAuthorized);
    checkSession();
    return unsubscribe;
  }, []);
  const access = useQuery({
    queryKey: ["v1", "platform-access"],
    queryFn: mobileApi.platformAccess,
    enabled: authorized === true,
    retry: false,
  });
  const isSuperAdmin = canEnterPlatformAdmin(access.data?.allowed);
  if (sessionError) return <View style={styles.loading}>
    <Text style={styles.sessionTitle}>Connection interrupted</Text>
    <Text style={styles.sessionCopy}>Your secure session is still saved. Reconnect and try again.</Text>
    <Pressable accessibilityRole="button" onPress={checkSession} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable>
  </View>;
  if (authorized === null) return <View style={styles.loading}><ActivityIndicator accessibilityLabel="Checking secure session" color={colors.olive} /></View>;
  if (!authorized) return <Redirect href="/welcome" />;
  return <><StatusBar style="dark" /><Tabs screenOptions={{
    headerShown: false,
    animation: "fade",
    // Batch 10 fix 4: keep visited tabs mounted and frozen off-screen so
    // switching tabs never remounts (and visibly reloads) a screen.
    lazy: true,
    freezeOnBlur: true,
    sceneStyle: { backgroundColor: colors.cream },
    tabBarActiveTintColor: colors.forest,
    tabBarInactiveTintColor: "#92978E",
    tabBarActiveBackgroundColor: "#F1F5EA",
    tabBarLabelStyle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.2, marginTop: 2 },
    tabBarStyle: styles.tabBar,
    tabBarItemStyle: styles.tabItem,
  }}>
    <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: props => <TabGlyph name="dashboard" {...props} /> }} />
    <Tabs.Screen name="social" options={{ title: "Social", tabBarIcon: props => <TabGlyph name="social" {...props} /> }} />
    {/* Route set stays stable: toggling href when the access check resolved
        remounted every tab scene. Non-admins simply get no button; the
        Admin screen itself still verifies permission server-side. */}
    <Tabs.Screen name="admin" options={{ title: "Admin", tabBarButton: isSuperAdmin ? undefined : () => null, tabBarIcon: props => <TabGlyph name="admin" {...props} /> }} />
    <Tabs.Screen name="settings" options={{ href: null }} />
  </Tabs></>;
}
const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.cream },
  sessionTitle: {color: colors.deepForest, fontSize: 22, fontWeight: "800", marginBottom: 8},
  sessionCopy: {color: colors.muted, fontSize: 15, lineHeight: 22, maxWidth: 300, textAlign: "center", marginBottom: 22},
  retry: {backgroundColor: colors.deepForest, borderRadius: 18, paddingHorizontal: 24, paddingVertical: 14},
  retryText: {color: "#FFFFFF", fontSize: 15, fontWeight: "800"},
  tabBar: { height: 84, paddingTop: 9, paddingBottom: 10, paddingHorizontal: 12, backgroundColor: "rgba(255,255,255,0.98)", borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, shadowColor: colors.deepForest, shadowOffset: { width: 0, height: -8 }, shadowOpacity: 0.07, shadowRadius: 20, elevation: 12 },
  tabItem: { borderRadius: 19, marginHorizontal: 5, paddingVertical: 3 },
});

