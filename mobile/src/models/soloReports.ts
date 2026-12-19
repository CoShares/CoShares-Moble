export type SoloLedgerRecord=Record<string,unknown>;
export type SoloReportLedger={
 snapshots:SoloLedgerRecord[];
 activities:SoloLedgerRecord[];
 holdings:SoloLedgerRecord[];
 balances:SoloLedgerRecord[];
 documents:SoloLedgerRecord[];
};
