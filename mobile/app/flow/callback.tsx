import { Redirect } from "expo-router";
// Hosted flow returns (brokerage, Stripe) are consumed by the flow
// session. A cold-arriving callback returns to the dashboard.
export default function FlowCallback() {
  return <Redirect href="/(tabs)" />;
}
