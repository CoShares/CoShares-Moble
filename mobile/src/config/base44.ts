/**
 * Public Base44 application identifier recovered from the read-only CoShares export.
 *
 * The identifier is embedded in Base44-managed production asset URLs throughout
 * the export (for example, index.html and the shared email helpers). It is an
 * application routing identifier, not a credential.
 */
export const COSHARES_BASE44_APP_ID = "68af168d9a8ec965957c3bb4";

export function resolveBase44AppId(override?: string): string {
  const appId = override?.trim() || COSHARES_BASE44_APP_ID;
  if (!/^[a-f0-9]{24}$/.test(appId)) {
    throw new Error("CoShares sign-in configuration is invalid");
  }
  return appId;
}

