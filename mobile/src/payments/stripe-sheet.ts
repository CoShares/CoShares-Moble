// Batch 16: native Stripe Payment Sheet for Club contributions, guarded
// like StoreKit. The installed dev client does not contain the Stripe
// native module until the next native build, and the publishable key /
// Apple Pay merchant ID come from app config (env placeholders, never
// hardcoded secrets). Any missing piece falls back to hosted checkout.
import Constants from "expo-constants";
import { TurboModuleRegistry } from "react-native";
import type { PaymentSheetSession } from "./review";

export type StripeConfig = { publishableKey: string | null; applePayMerchantId: string | null };

export function stripeConfig(): StripeConfig {
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const str = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
  return {
    publishableKey: str(extra.stripePublishableKey),
    applePayMerchantId: str(extra.applePayMerchantId),
  };
}

export function nativeStripeAvailable(): boolean {
  try {
    return Boolean(TurboModuleRegistry.get("StripeSdk"));
  } catch {
    return false;
  }
}

type StripeModule = typeof import("@stripe/stripe-react-native");

async function loadStripe(): Promise<StripeModule | undefined> {
  if (!nativeStripeAvailable()) return undefined;
  return import("@stripe/stripe-react-native");
}

// Returns "paid" when the member completed the sheet (contribution stays
// pending until the Club Ledger confirms), "cancelled" when they backed
// out, and throws on a real error so the caller can offer hosted checkout.
export async function presentContributionPaymentSheet(input: {
  session: PaymentSheetSession;
  clubName: string;
}): Promise<"paid" | "cancelled"> {
  const stripe = await loadStripe();
  if (!stripe) throw new Error("Stripe Payment Sheet is not in this build yet.");
  const config = stripeConfig();
  const publishableKey = input.session.publishableKey || config.publishableKey;
  if (!publishableKey) throw new Error("Stripe publishable key is not configured.");
  await stripe.initStripe({
    publishableKey,
    merchantIdentifier: config.applePayMerchantId ?? undefined,
    urlScheme: "coshares",
  });
  const init = await stripe.initPaymentSheet({
    merchantDisplayName: "CoShares",
    paymentIntentClientSecret: input.session.paymentIntentClientSecret,
    customerId: input.session.customerId ?? undefined,
    customerEphemeralKeySecret: input.session.customerEphemeralKeySecret ?? undefined,
    applePay: config.applePayMerchantId
      ? { merchantCountryCode: "US" }
      : undefined,
    googlePay: { merchantCountryCode: "US", testEnv: false },
    link: { display: stripe.PaymentSheet.LinkDisplay.AUTOMATIC },
    returnURL: "coshares://flow/callback",
    primaryButtonLabel: `Contribute to ${input.clubName}`,
    allowsDelayedPaymentMethods: true,
  });
  if (init.error) throw new Error(init.error.message || "Payment options could not load.");
  const result = await stripe.presentPaymentSheet();
  if (result.error) {
    if (result.error.code === "Canceled") return "cancelled";
    throw new Error(result.error.message || "The payment could not be completed.");
  }
  return "paid";
}
