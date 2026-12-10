import { evaluateAlternatives } from './adversarial';
import type { EvidencePackage } from './evidence';
import type { Scenario } from './types';

export const COURTROOM_SOURCES = [
  { title: 'Civil Evidence Act 1995, section 8 — proof of statements in documents', url: 'https://www.legislation.gov.uk/ukpga/1995/38/section/8' },
  { title: 'Civil Evidence Act 1995, section 4 — considerations when weighing hearsay', url: 'https://www.legislation.gov.uk/ukpga/1995/38/section/4' },
  { title: 'CPR Part 35 — experts and assessors', url: 'https://www.justice.gov.uk/courts/procedure-rules/civil/rules/part35' },
] as const;

export interface TrialNotes {
  claimant: string;
  defence: string;
  document: string;
  custody: string;
  scope: string;
  expert: string;
}
export const EMPTY_TRIAL_NOTES: TrialNotes = { claimant: '', defence: '', document: '', custody: '', scope: '', expert: '' };
export type TrialPerspective = 'claimant' | 'defence' | 'bench';
export interface TrialIssue { id: string; title: string; question: string; note: string; status: 'not_supplied' | 'unverified_note'; sourceUrl: string }

/** Counts unanswered preparation fields, never evidential strength or likelihood of success. */
export function trialIssues(notes: TrialNotes): TrialIssue[] {
  const fields = [
    { id: 'document', title: 'Document authenticity', question: 'Who created this record, and how can the original or authenticated copy be proved? A hash alone does not authenticate its source.', sourceUrl: COURTROOM_SOURCES[0].url },
    { id: 'custody', title: 'Acquisition & custody', question: 'Who acquired the record, when, by what method, and what transfers or transformations occurred? Consider contemporaneity and reliability.', sourceUrl: COURTROOM_SOURCES[1].url },
    { id: 'scope', title: 'Identity & legal scope', question: 'What independently sourced facts link the alleged conduct to a person, the relevant instrument and the applicable legal regime?', sourceUrl: COURTROOM_SOURCES[0].url },
    { id: 'expert', title: 'Independent expert review', question: 'Which appropriately qualified expert will verify methods, limitations and duties under the applicable court directions?', sourceUrl: COURTROOM_SOURCES[2].url },
  ] as const;
  return fields.map(f => ({ ...f, note: notes[f.id].trim(), status: notes[f.id].trim() ? 'unverified_note' : 'not_supplied' }));
}

export function buildTrialReview(p: EvidencePackage, s: Scenario, notes: TrialNotes, evidenceRef: string) {
  if (p.caseRef !== s.caseRef) throw new Error('Case and evidence package do not match.');
  const record = p.technicalAppendix.records.find(r => r.ref === evidenceRef);
  if (!record) throw new Error('Select an evidence reference from this package.');
  const issues = trialIssues(notes);
  const alternatives = evaluateAlternatives(s);
  return {
    schema: 'probata.adversarial-review/1',
    status: 'UNSIGNED_SIMULATION' as const,
    caseRef: p.caseRef,
    provenance: s.live ? 'Real public tape; participant identity unavailable' : 'Synthetic benchmark; not a real allegation',
    evidencePackageHash: p.auditTrail.packageHash,
    datasetHash: p.auditTrail.datasetHash,
    record,
    notes: { ...notes },
    issues,
    unansweredFields: issues.filter(i => i.status === 'not_supplied').length,
    alternatives,
    turns: [
      { perspective: 'claimant' as const, title: 'Opening submission', text: notes.claimant.trim() || 'No claimant submission supplied.', refs: [record.ref] },
      { perspective: 'defence' as const, title: 'Challenge & alternative explanations', text: notes.defence.trim() || 'No defence submission supplied. Missing submissions do not imply concession.', refs: [record.ref] },
      { perspective: 'bench' as const, title: 'Review questions — no ruling', text: `${issues.filter(i => i.status === 'not_supplied').length} of 4 preparation fields unanswered. Supplied notes remain unverified. Determine authenticity, weight, scope and expert requirements through qualified review; no admissibility decision or finding follows.`, refs: [record.ref] },
    ],
    limitations: [...new Set([...p.technicalAppendix.limitations, 'Detector confidence is not probability of guilt or litigation success.', 'Section 8 concerns proof of documentary statements, not a universal test certifying computer evidence.', 'No judicial judgment, admissibility ruling, identity attribution or liability determination is generated.'])],
    sources: COURTROOM_SOURCES,
  };
}

export type TrialReview = ReturnType<typeof buildTrialReview>;
export function trialMarkdown(r: TrialReview): string {
  return `# Adversarial trial review — ${r.caseRef}\n\nUNSIGNED SIMULATION · ${r.provenance}\n\nEvidence package SHA-256: ${r.evidencePackageHash}\nDataset SHA-256: ${r.datasetHash}\n\n## Selected record\n${JSON.stringify(r.record, null, 2)}\n\n${r.turns.map(t => `## ${t.title}\n${t.text}\nEvidence reference: ${t.refs.join(', ')}`).join('\n\n')}\n\n## Preparation questions\n${r.issues.map(i => `### ${i.title}\n${i.question}\nStatus: ${i.status}\nInvestigator note: ${i.note || 'Not supplied'}\nSource: ${i.sourceUrl}`).join('\n\n')}\n\n## Alternative hypotheses\n${r.alternatives.map(a => `### ${a.title} — ${a.status}\n${a.observations.join('\n')}\nMissing: ${a.missing.join('; ')}\nReferences: ${a.refs.join(', ') || 'None'}`).join('\n\n')}\n\n## Limitations\n${r.limitations.map(l => `- ${l}`).join('\n')}\n\n## Official sources\n${r.sources.map(s => `- ${s.title}: ${s.url}`).join('\n')}\n`;
}