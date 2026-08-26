import { BootstrapResponseSchema, EnvironmentRef, PortfolioDtoSchema } from "@contracts/v1";
import { createAuthenticatedBase44Client } from "./base44";

async function invoke<T>(name: string, body: Record<string, unknown>, parse: (value: unknown) => T): Promise<T> {
  const client = await createAuthenticatedBase44Client();
  const response = await client.functions.invoke(name, body);
  return parse(response?.data ?? response);
}
export const mobileApi = {
  bootstrap: () => invoke("mobileBootstrap", { apiVersion: "v1" }, v => BootstrapResponseSchema.parse(v)),
  portfolio: (ref: EnvironmentRef) => invoke("mobileEnvironmentRead", { apiVersion: "v1", operation: "portfolio", ref }, v => PortfolioDtoSchema.parse(v)),
};
