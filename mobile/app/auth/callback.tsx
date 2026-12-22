import { Redirect } from "expo-router";
// Hosted-auth returns are consumed by the auth session flow itself.
// A callback link that arrives cold (email link, universal link)
// lands here and returns the member to the app entry, never a dead end.
export default function AuthCallback() {
  return <Redirect href="/" />;
}
