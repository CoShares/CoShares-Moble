export type SoloArea = "home" | "invest" | "coach" | "more";
export type InvestSection = "portfolio" | "ideas" | "reports";

export const soloAreaRoutes = {
  home: "/solo",
  invest: "/solo/invest",
  coach: "/solo/coach",
  more: "/solo/more",
} as const;

export const soloAreas: { key: SoloArea; label: string; glyph: string }[] = [
  { key: "home", label: "Home", glyph: "⌂" },
  { key: "invest", label: "Invest", glyph: "◇" },
  { key: "coach", label: "Coach", glyph: "✦" },
  { key: "more", label: "More", glyph: "•••" },
];

export const investSections: { key: InvestSection; label: string }[] = [
  { key: "portfolio", label: "Portfolio" },
  { key: "ideas", label: "Ideas" },
  { key: "reports", label: "Reports" },
];

// Primary Solo tabs expose their records directly. These routes remain useful
// for deep links, but users should never have to visit a directory screen first.
export const soloDirectDestinations = {
  conversation: "/solo/coach-conversation",
  opportunity: "/solo/idea-detail",
  report: "/solo/generate-report",
} as const;

export const soloInlinePortfolioDestinations: SoloDetailKey[] = [
  "performance", "insights", "holdings", "allocation", "activity", "transactions", "closed-positions",
];

export const soloDestinationDataSource = {
  performance: "portfolio", holdings: "portfolio", allocation: "portfolio",
  insights: "portfolio", activity: "activity", transactions: "activity", "closed-positions": "activity",
  "coach-conversation": "ai",
} as const;

export type SoloDetailKey =
  | "setup" | "performance" | "insights" | "activity" | "allocation" | "holdings" | "closed-positions" | "transactions"
  | "saved-opportunities" | "add-opportunity" | "idea-detail" | "generate-report"
  | "coach-history" | "coach-memory" | "coach-conversation" | "accounts" | "brokerage-detail" | "add-brokerage" | "upload-brokerage-statement"
  | "upload-bank-statement" | "portfolio-settings" | "billing";

export const soloDetails: Record<SoloDetailKey, { eyebrow: string; title: string; copy: string; rows: string[]; action?: string }> = {
  setup: { eyebrow: "GET STARTED", title: "Portfolio setup", copy: "A guided setup space for defining the personal portfolio experience.", rows: ["Portfolio profile", "Investing preferences", "Review & finish"], action: "Continue setup" },
  performance: { eyebrow: "PORTFOLIO", title: "Performance", copy: "Authoritative value, cost basis, and gain/loss from your active Solo portfolio source.", rows: ["Performance summary", "Time period", "Benchmark comparison"] },
  insights: { eyebrow: "PERSONAL INSIGHTS", title: "Your overview", copy: "A private summary of invested securities, cash, and positions.", rows: ["Invested securities", "Cash", "Positions"] },
  activity: { eyebrow: "ACTIVITY", title: "Recent activity", copy: "Your portfolio activity, ordered for mobile review.", rows: ["Latest update", "Previous update", "Earlier activity"] },
  allocation: { eyebrow: "PORTFOLIO", title: "Allocation", copy: "Your current allocation by asset type from the active brokerage source.", rows: ["Asset classes", "Sectors", "Concentration"] },
  holdings: { eyebrow: "PORTFOLIO", title: "Holdings", copy: "Open positions synchronized across CoShares.", rows: ["Holding detail", "Position performance", "Research & notes"] },
  "closed-positions": { eyebrow: "PORTFOLIO", title: "Closed positions", copy: "Completed positions calculated from your portfolio activity.", rows: ["Recently closed", "Realized outcome", "Position detail"] },
  transactions: { eyebrow: "PORTFOLIO", title: "Transaction history", copy: "Read-only activity from your authoritative Solo ledger.", rows: ["Recent transactions", "Filters", "Transaction detail"] },
  "saved-opportunities": { eyebrow: "IDEAS", title: "Saved opportunities", copy: "The member's private research shortlist.", rows: ["Opportunity card", "Investment thesis", "Private notes"] },
  "add-opportunity": { eyebrow: "IDEAS", title: "Add an opportunity", copy: "Capture private research without placing a trade.", rows: ["Opportunity name", "Thesis", "Notes"], action: "Save opportunity" },
  "idea-detail": { eyebrow: "IDEAS", title: "Research workspace", copy: "Review opportunities and save an investment thesis across CoShares.", rows: ["Thesis", "Supporting notes", "Review checklist"], action: "Save research" },
  "generate-report": { eyebrow: "REPORT STUDIO", title: "On-demand reports", copy: "Build a fresh native report from your authorized current and historical Solo portfolio ledgers.", rows: ["Report type", "Reporting period", "Account and comparison"], action: "Generate preview" },
  "coach-history": { eyebrow: "SOLO COACH", title: "Conversation history", copy: "Your saved Coach conversations and messages.", rows: ["Portfolio review", "Risk discussion", "Research plan"] },
  "coach-memory": { eyebrow: "SOLO COACH", title: "Memory & preferences", copy: "Review the personal context the future Coach may use.", rows: ["Investing goals", "Communication style", "Topics to remember"], action: "Manage preferences" },
  "coach-conversation": { eyebrow: "SOLO COACH", title: "Conversation", copy: "Save conversation history now; model responses remain disabled until Anthropic is integrated.", rows: ["Your question", "Coach response", "Follow-up context"] },
  accounts: { eyebrow: "MORE", title: "Accounts", copy: "Manage your shared Solo brokerage connections securely.", rows: ["Connection status", "Selected accounts", "Sync and connection actions"] },
  "brokerage-detail": { eyebrow: "ACCOUNTS", title: "Brokerage connection", copy: "Review your shared connection and open secure brokerage management.", rows: ["Connection status", "Last sync", "Reconnect or disconnect"] },
  "add-brokerage": { eyebrow: "ACCOUNTS", title: "Add a brokerage", copy: "Choose and authorize a brokerage through secure CoShares management.", rows: ["Choose brokerage", "Connect securely", "Refresh shared ledgers"], action: "Continue securely" },
  "upload-brokerage-statement": { eyebrow: "ACCOUNTS", title: "Brokerage statement", copy: "A future secure statement-upload flow.", rows: ["Choose document", "Review details", "Submit securely"], action: "Choose later" },
  "upload-bank-statement": { eyebrow: "ACCOUNTS", title: "Bank statement", copy: "A future secure bank-statement upload flow.", rows: ["Choose document", "Review details", "Submit securely"], action: "Choose later" },
  "portfolio-settings": { eyebrow: "MORE", title: "Portfolio settings", copy: "Personalize the Solo portfolio without changing financial data.", rows: ["Portfolio name", "Strategy", "Notes & preferences"], action: "Save later" },
  billing: { eyebrow: "MORE", title: "Billing & membership", copy: "Subscription information will appear here when connected.", rows: ["Current membership", "Billing cadence", "Manage membership"] },
};

export function isSoloDetail(value: string): value is SoloDetailKey { return value in soloDetails; }
