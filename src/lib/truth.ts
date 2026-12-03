// Truth Protocol: parse AI answers for certainty labels and render badges.
// Only labels actually present in the response text are shown — decorative
// labels are never added automatically.

export type TruthLabel =
  | 'VERIFIED WITH SOURCES'
  | 'REASONED ANSWER'
  | 'UNVERIFIED'
  | 'CONFLICTING EVIDENCE'
  | 'INSUFFICIENT INFORMATION';

const LABEL_PATTERNS: { label: TruthLabel; regex: RegExp }[] = [
  { label: 'VERIFIED WITH SOURCES', regex: /verified (?:with|by) sources/i },
  { label: 'REASONED ANSWER', regex: /reasoned (?:answer|conclusion)/i },
  { label: 'UNVERIFIED', regex: /unverified/i },
  { label: 'CONFLICTING EVIDENCE', regex: /conflicting evidence/i },
  { label: 'INSUFFICIENT INFORMATION', regex: /insufficient information/i },
];

export function extractTruthLabels(text: string): TruthLabel[] {
  const found: TruthLabel[] = [];
  for (const { label, regex } of LABEL_PATTERNS) {
    if (regex.test(text)) found.push(label);
  }
  return found;
}

export const TRUTH_STYLES: Record<TruthLabel, string> = {
  'VERIFIED WITH SOURCES': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'REASONED ANSWER': 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'UNVERIFIED': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'CONFLICTING EVIDENCE': 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  'INSUFFICIENT INFORMATION': 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export const TRUTH_DESCRIPTIONS: Record<TruthLabel, string> = {
  'VERIFIED WITH SOURCES': 'Backed by real, citable sources the assistant actually consulted.',
  'REASONED ANSWER': "The assistant's own reasoning — not externally verified.",
  'UNVERIFIED': 'Plausible but not confirmed. Treat with caution.',
  'CONFLICTING EVIDENCE': 'Sources or reasoning disagree; the disagreement is explained.',
  'INSUFFICIENT INFORMATION': 'Cannot be answered reliably with what is available.',
};
