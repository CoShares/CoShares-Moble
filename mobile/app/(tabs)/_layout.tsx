import { Tabs } from "expo-router";
import { colors } from "@/theme/tokens";
export default function TabsLayout() { return <Tabs screenOptions={{ tabBarActiveTintColor: colors.olive, headerStyle: { backgroundColor: colors.cream }, sceneStyle: { backgroundColor: colors.cream } }}><Tabs.Screen name="index" options={{ title: "Dashboard" }} /><Tabs.Screen name="social" options={{ title: "Social" }} /><Tabs.Screen name="settings" options={{ title: "Settings" }} /></Tabs>; }
