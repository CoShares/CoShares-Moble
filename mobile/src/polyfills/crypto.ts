import { getRandomValues, randomUUID } from "expo-crypto";

type NativeCrypto = {
  getRandomValues?: typeof getRandomValues;
  randomUUID?: typeof randomUUID;
};

const runtimeGlobals = globalThis as unknown as Record<string, unknown>;
const existingCrypto = runtimeGlobals.crypto as NativeCrypto | undefined;

if (!existingCrypto) {
  runtimeGlobals.crypto = { getRandomValues, randomUUID };
} else {
  if (!existingCrypto.getRandomValues) existingCrypto.getRandomValues = getRandomValues;
  if (!existingCrypto.randomUUID) existingCrypto.randomUUID = randomUUID;
}
