import { describe, expect, it } from 'vitest';
import { buildTrialReview, EMPTY_TRIAL_NOTES, trialIssues, trialMarkdown } from '@/lib/forge/courtroom';
import { buildEvidencePackage } from '@/lib/forge/evidence';
import { runDetector } from '@/lib/forge/detection';
import { getScenarios } from '@/lib/forge/scenarios';
import { DEFAULT_SETTINGS } from '@/lib/forge/types';

async function fixture() {
  const scenario = getScenarios()[0];
  if (!scenario) throw new Error('Missing fixture');
  const p = await buildEvidencePackage(runDetector(scenario, DEFAULT_SETTINGS), scenario, { role: 'analyst', status: 'new', generatedAt: new Date('2026-12-10T18:00:00Z'), threshold: 60, cap: 95, narratives: {}, audit: [] });
  const ref = p.technicalAppendix.records[0]?.ref;
  if (!ref) throw new Error('Missing record');
  return { scenario, p, ref };
}

describe('Adversarial trial preparation', () => {
  it('counts exactly four unanswered preparation fields without grading liability', () => {
    expect(trialIssues(EMPTY_TRIAL_NOTES).filter(i => i.status === 'not_supplied')).toHaveLength(4);
    const issues = trialIssues({ ...EMPTY_TRIAL_NOTES, document: ' Original copy supplied ' });
    expect(issues.filter(i => i.status === 'not_supplied')).toHaveLength(3);
    expect(issues.find(i => i.id === 'document')?.status).toBe('unverified_note');
  });
  it('rejects an evidence reference outside the selected package', async () => {
    const { p, scenario } = await fixture();
    expect(() => buildTrialReview(p, scenario, EMPTY_TRIAL_NOTES, 'nonexistent')).toThrow();
  });
  it('rejects a package belonging to a different case', async () => {
    const { p, scenario, ref } = await fixture();
    expect(() => buildTrialReview(p, { ...scenario, caseRef: 'OTHER' }, EMPTY_TRIAL_NOTES, ref)).toThrow();
  });
  it('preserves package hashes, contrary submissions and reference-linked alternatives', async () => {
    const { p, scenario, ref } = await fixture();
    const r = buildTrialReview(p, scenario, { ...EMPTY_TRIAL_NOTES, defence: 'The parent order was scheduled.' }, ref);
    expect(r.evidencePackageHash).toBe(p.auditTrail.packageHash);
    expect(r.datasetHash).toBe(p.auditTrail.datasetHash);
    expect(r.notes.defence).toBe('The parent order was scheduled.');
    expect(r.turns.every(t => t.refs.includes(ref))).toBe(true);
    expect(r.status).toBe('UNSIGNED_SIMULATION');
    expect(trialMarkdown(r)).toContain(p.auditTrail.packageHash);
  });
  it('does not mark notes verified or remove alternatives when all fields are supplied', async () => {
    const { p, scenario, ref } = await fixture();
    const r = buildTrialReview(p, scenario, { claimant: 'Claim', defence: 'Disputed', document: 'Copy', custody: 'Log', scope: 'UK', expert: 'Pending' }, ref);
    expect(r.unansweredFields).toBe(0);
    expect(r.issues.every(i => i.status === 'unverified_note')).toBe(true);
    expect(r.alternatives).toHaveLength(3);
    expect(r.alternatives.every(a => a.status === 'compatible' || a.status === 'inconclusive')).toBe(true);
  });
});