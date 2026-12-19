// Presentation choices only. Actual model access and credit pricing remain server-owned.
export const coachModels = [
  { id: "claude-haiku", label: "Claude Haiku (Light)" },
  { id: "claude-sonnet", label: "Claude Sonnet (Balanced)" },
  { id: "claude-opus", label: "Claude Opus (Advanced)" },
] as const;
export function coachModelLabel(id: string, configuredLabel?: string) {
  return coachModels.find(model => model.id === id)?.label ?? configuredLabel ?? id;
}
