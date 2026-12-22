import { Component, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme/tokens";

// One screen failure never kills the app. The member sees a calm,
// branded recovery with a retry that remounts only this subtree.
export class ErrorBoundary extends Component<
  { children: ReactNode; label?: string },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    // No member data in logs; the boundary itself is the recovery.
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={s.root}>
        <Text style={s.eyebrow}>COSHARES</Text>
        <Text style={s.title}>This screen needs a moment.</Text>
        <Text style={s.copy}>
          Nothing was lost. Your account and groups are safe in the ledger.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Retry ${this.props.label ?? "screen"}`}
          onPress={() => this.setState({ failed: false })}
          style={s.button}
        >
          <Text style={s.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  eyebrow: { color: colors.teal, fontSize: 10, fontWeight: "800", letterSpacing: 1.8 },
  title: {
    color: colors.deepForest,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 10,
    textAlign: "center",
  },
  copy: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    textAlign: "center",
    maxWidth: 300,
  },
  button: {
    marginTop: 20,
    backgroundColor: colors.deepForest,
    borderRadius: 16,
    paddingHorizontal: 24,
    paddingVertical: 13,
  },
  buttonText: { color: colors.white, fontSize: 14, fontWeight: "800" },
});
