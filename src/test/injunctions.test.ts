import { describe, it, expect } from 'vitest';
import { EMPTY_INJUNCTION, buildInjunctionDraft, injunctionGaps, parseMinorUnits, servicePayload, traceLedger } from '@/lib/forge/injunctions';
import { getScenarios } from '@/lib/forge/scenarios';
import { runDetector } from '@/lib/forge/detection';
import { buildEvidencePackage } from '@/lib/forge/evidence';
import { DEFAULT_SETTINGS } from '@/lib/forge/types';

describe('single-asset illustrative tracing', () => {
  it('caps LIBR at the depleted balance, without replenishment by later other deposits', () => {
    const result = traceLedger([{ kind: 'claimant', amount: 10000, ref: 'opening' }, { kind: 'other', amount: 10000, ref: 'other' }, { kind: 'withdrawal', amount: 15000, ref: 'payment' }, { kind: 'other', amount: 20000, ref: 'later' }]);
    expect(result.balance).toBe(25000); expect(result.libr).toBe(5000); expect(result.proportional).toBe(2500);
  });
  it('does not restore exhausted claimant funds from unrelated deposits', () => {
    expect(traceLedger([{ kind: 'claimant', amount: 100, ref: 'a' }, { kind: 'withdrawal', amount: 100, ref: 'b' }, { kind: 'other', amount: 100, ref: 'c' }]).libr).toBe(0);
  });
  it('rejects withdrawals exceeding the preceding balance', () => {
    expect(() => traceLedger([{ kind: 'withdrawal', amount: 100, ref: 'x' }])).toThrow('Withdrawal exceeds');
  });
  it('requires a source reference for each movement', () => { expect(() => traceLedger([{ kind: 'claimant', amount: 100, ref: '' }])).toThrow('source reference'); });
  it('rejects non-positive and fractional minor units', () => { for (const n of [0, -1, 0.5, NaN]) expect(() => traceLedger([{ kind: 'claimant', amount: n, ref: 'a' }])).toThrow(); });
  it('converts decimal values exactly and rejects unsupported precision', () => { expect(parseMinorUnits('123.45')).toBe(12345); expect(parseMinorUnits('0.01')).toBe(1); expect(() => parseMinorUnits('1.001')).toThrow(); });
});
describe('service and legal draft safeguards', () => {
  it('returns undispatched metadata only, requiring HTTPS without credentials', () => {
    const d = { ...EMPTY_INJUNCTION, wallet: 'user-supplied-target', chain: 'Ethereum', orderUrl: 'https://example.org/order' };
    const payload = servicePayload(d, 'package-hash');
    expect(payload.status).toBe('DRAFT_NOT_DISPATCHED'); expect(payload.evidencePackageHash).toBe('package-hash'); expect(payload.authority).toBe('NOT PROVIDED');
    expect(() => servicePayload({ ...d, orderUrl: 'http://example.org/order' }, 'x')).toThrow();
    expect(() => servicePayload({ ...d, orderUrl: 'https://user:password@example.org/order' }, 'x')).toThrow();
  });
  it('requires case-specific expense and undertaking inputs, with no default allowance', () => { const gaps = injunctionGaps(EMPTY_INJUNCTION, 'freezing'); expect(gaps).toContain('expenses'); expect(gaps).toContain('undertaking'); expect(EMPTY_INJUNCTION.expenses).toBe(''); });
  it('anchors preparation to the evidence package rather than calculating an enforcement award', async () => {
    const s = getScenarios()[0]; if (!s) throw new Error('Fixture unavailable');
    const p = await buildEvidencePackage(runDetector(s, DEFAULT_SETTINGS), s, { role: 'analyst', status: 'new', generatedAt: new Date('2026-12-02T04:34:00Z'), threshold: 60, cap: 95, narratives: {}, audit: [] });
    const d = buildInjunctionDraft(p, EMPTY_INJUNCTION, 'freezing', traceLedger([]), 'GBP');
    expect(d.includes(p.auditTrail.packageHash)).toBe(true); expect(d.includes(p.auditTrail.datasetHash)).toBe(true);
    expect(injunctionGaps(EMPTY_INJUNCTION, 'service')).toContain('serviceAuthority');
  });
});