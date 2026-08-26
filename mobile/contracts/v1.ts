import { z } from "zod";

export const EnvironmentRefSchema = z.discriminatedUnion("environment", [
  z.object({ environment: z.literal("club"), environmentId: z.string().min(1) }),
  z.object({ environment: z.literal("solo"), environmentId: z.string().min(1) }),
  z.object({ environment: z.literal("circle"), environmentId: z.string().min(1) }),
]);
export type EnvironmentRef = z.infer<typeof EnvironmentRefSchema>;

export const CapabilitySchema = z.enum([
  "read:overview", "read:portfolio", "read:activity", "read:members",
  "read:ideas", "read:reports", "write:idea", "write:comment",
  "write:reaction", "write:vote", "write:manual_contribution",
  "write:privacy", "launch:broker", "launch:payment",
]);
export type Capability = z.infer<typeof CapabilitySchema>;

export const EnvironmentSummarySchema = EnvironmentRefSchema.and(z.object({
  name: z.string(), role: z.string(), tier: z.string().optional(), capabilities: z.array(CapabilitySchema),
}));

export const BootstrapResponseSchema = z.object({
  apiVersion: z.literal("v1"),
  user: z.object({ id: z.string(), displayName: z.string(), email: z.string().email().optional() }),
  environments: z.array(EnvironmentSummarySchema),
});
export type BootstrapResponse = z.infer<typeof BootstrapResponseSchema>;

export const PortfolioDtoSchema = z.object({
  environment: z.enum(["club", "solo", "circle"]), environmentId: z.string(),
  connection: z.object({ connected: z.boolean(), provider: z.string().optional(), lastSyncedAt: z.string().optional() }),
  balances: z.array(z.object({ currency: z.string(), cash: z.number().nullable(), marketValue: z.number().nullable(), totalValue: z.number().nullable() })),
  holdings: z.array(z.object({ symbol: z.string(), name: z.string().optional(), quantity: z.number().nullable(), price: z.number().nullable(), marketValue: z.number().nullable(), gainLoss: z.number().nullable() })),
  activity: z.array(z.object({ id: z.string(), type: z.string(), symbol: z.string().optional(), amount: z.number().nullable(), date: z.string().nullable(), status: z.string().optional() })),
  privacyFiltered: z.boolean(),
});
export type PortfolioDto = z.infer<typeof PortfolioDtoSchema>;

export type MobileFunctionEnvelope<T> = { data: T } | { error: { code: string; message: string } };
