// Public, provider-independent Coach contracts. Prices and balances are server-owned.
export type CoachModel = {
  id: string;
  label: string;
  creditCostPer1kTokens: number;
  maxOutputTokens: number;
  isDefault: boolean;
};
export type CoachRequest = {
  soloProfileId: string;
  conversationId?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  prompt: string;
  modelId: string;
  creditSource: "auto" | "elite" | "club" | "personal";
  useData: boolean;
  /**
   * Optional environment/report contract for the shared server Coach route.
   * These fields describe which reporting surface the client is asking for;
   * the server must still re-authorize the user and filter every report.
   */
  environment?: "solo" | "circle" | "club";
  reportMode?: "auto";
  allowedReportIds?: string[];
  reportAccess?: "authorized_read_only";
  directLedgerAccess?: false;
};
export type CoachReply = {
  content: string;
  conversationId: string | null;
  persistence: "saved" | "failed" | "unconfirmed";
  modelId: string;
  creditSource: string;
  creditsUsed: number;
  creditsRefunded: number;
  balance: number;
  dataUsed: string[];
  completenessNote: string | null;
  memoryExtracted: boolean;
};
