import { Redirect } from "expo-router";
// Legacy explore destinations now live in their real environments.
// Never show a placeholder screen in a release build.
export default function ExploreRedirect() {
  return <Redirect href="/(tabs)" />;
}
