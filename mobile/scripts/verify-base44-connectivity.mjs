import { Base44Error, createClient } from "@base44/sdk";

const appId = "68af168d9a8ec965957c3bb4";
const client = createClient({ appId });

try {
  await client.auth.me();
  throw new Error("Safety check failed: an unauthenticated CI client received a user session");
} catch (error) {
  if (error instanceof Base44Error && [401, 403].includes(error.status)) {
    console.log(`Base44 connectivity verified for app ${appId}: authentication is required (${error.status}).`);
    process.exitCode = 0;
  } else {
    throw error;
  }
} finally {
  client.cleanup();
}

