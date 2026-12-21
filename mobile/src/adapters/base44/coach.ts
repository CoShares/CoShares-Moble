import { z } from "zod";
import type { CoachReply, CoachRequest } from "../../models/coach";

// Translate only here: aiCoachRun retains its existing web API shape.
export function coachRequestBody(input: CoachRequest) {
  const history = (input.history ?? [])
    .filter(message => (message.role === "user" || message.role === "assistant") && message.content.trim())
    .slice(-49)
    .map(message => ({ role: message.role, content: message.content.trim() }));
  return {
    club_id: input.soloProfileId,
    // Web sends null for a new conversation; preserve that exact API shape.
    conversation_id: input.conversationId || null,
    // Match the web Coach: the shared route receives the active transcript plus
    // the new turn. It owns report/tool selection, memory, persistence and credits.
    messages: [...history, { role: "user" as const, content: input.prompt }],
    model_id: input.modelId,
    credit_source: input.creditSource,
    auto_club_data: input.useData,
    // Club/Circle Coach may ask the shared route to select an authorized
    // on-demand report. These flags never grant access: aiCoachRun must
    // re-check membership, tier, role, member privacy and report permissions.
    ...(input.environment?{environment:input.environment}:{}),
    ...(input.reportMode?{report_mode:input.reportMode}:{}),
    ...(input.allowedReportIds?{allowed_report_ids:input.allowedReportIds}:{}),
    ...(input.reportAccess?{report_access:input.reportAccess}:{}),
    ...(input.directLedgerAccess===false?{direct_ledger_access:false}:{}),
    generate_title: !input.conversationId,
    ...(input.clientRequestId?{client_request_id:input.clientRequestId}:{}),
  };
}
// Web consumes the answer and treats all other fields as optional metadata.
// Native must not reject a valid charged answer merely because the server adds
// richer report-source, memory, or accounting details.
const Reply = z.object({ response: z.string().min(1) }).passthrough();
function finite(value:unknown){const number=typeof value==="number"?value:typeof value==="string"&&value.trim()?Number(value):NaN;return Number.isFinite(number)?Math.max(0,number):0;}
function dataLabels(value:unknown){if(!Array.isArray(value))return[];return value.flatMap(item=>{if(typeof item==="string"&&item.trim())return[item.trim()];if(!item||typeof item!=="object")return[];const row=item as Record<string,unknown>;const label=[row.label,row.name,row.title,row.report_name,row.reportName,row.type].find(candidate=>typeof candidate==="string"&&candidate.trim());return typeof label==="string"?[label]:[];});}
export function normalizeCoachReply(value: unknown): CoachReply {
  const reply = Reply.parse(value);
  const conversationId=typeof reply.conversation_id==="string"&&reply.conversation_id?reply.conversation_id:null;
  const persistence=reply.persistence_status==="failed"?"failed":conversationId?"saved":"unconfirmed";
  const completenessNote=typeof reply.completeness_note==="string"?reply.completeness_note:null;
  return {
    content: reply.response, conversationId,
    // The current web response does not require the newer accounting metadata.
    // A confirmed conversation ID means the shared Solo exchange was persisted
    // unless the server explicitly reports a failure.
    persistence,
    modelId: typeof reply.model==="string"?reply.model:"server-selected", creditSource: typeof reply.credit_source==="string"?reply.credit_source:"auto",
    creditsUsed: finite(reply.credits_used), creditsRefunded: finite(reply.credits_refunded), balance: finite(reply.balance),
    dataUsed: dataLabels(reply.club_data_used), completenessNote,
    memoryExtracted: Array.isArray(reply.memory_extracted)?reply.memory_extracted.length>0:Boolean(reply.memory_extracted),
  };
}
