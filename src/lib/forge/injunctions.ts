import type { EvidencePackage } from './evidence';

export const INJUNCTION_SOURCES = [
  { title: 'CPR Part 25 — interim remedies; current freezing injunction rules and model orders', url: 'https://www.justice.gov.uk/courts/procedure-rules/civil/rules/part25' },
  { title: 'Senior Courts Act 1981, section 37', url: 'https://www.legislation.gov.uk/ukpga/1981/54/section/37' },
  { title: 'CPR Part 6 — alternative service and service outside the jurisdiction', url: 'https://www.justice.gov.uk/courts/procedure-rules/civil/rules/part06' },
  { title: 'D’Aloia v Persons Unknown [2022] EWHC 1723 (Ch) — fact-specific alternative service', url: 'https://caselaw.nationalarchives.gov.uk/ewhc/ch/2022/1723' },
  { title: 'Foskett v McKeown — House of Lords judgment, 18 May 2000', url: 'https://publications.parliament.uk/pa/ld199900/ldjudgmt/jd000518/foskett.htm' },
] as const;

export interface InjunctionDetails {
  applicant: string; respondent: string; court: string; claim: string;
  amount: string; assets: string; risk: string; jurisdiction: string;
  disclosure: string; undertaking: string; expenses: string; returnHearing: string;
  wallet: string; chain: string; orderUrl: string; serviceReason: string;
  serviceAuthority: string; custody: string;
}
export const EMPTY_INJUNCTION: InjunctionDetails = {
  applicant: '', respondent: '', court: '', claim: '', amount: '', assets: '', risk: '',
  jurisdiction: '', disclosure: '', undertaking: '', expenses: '', returnHearing: '',
  wallet: '', chain: '', orderUrl: '', serviceReason: '', serviceAuthority: '', custody: '',
};
export type DraftKind = 'freezing' | 'service' | 'tracing';
export function injunctionGaps(d: InjunctionDetails, kind: DraftKind): string[] {
  const keys: (keyof InjunctionDetails)[] = kind === 'service'
    ? ['applicant', 'respondent', 'wallet', 'chain', 'orderUrl', 'serviceReason', 'serviceAuthority', 'jurisdiction', 'custody']
    : ['applicant', 'respondent', 'court', 'claim', 'amount', 'assets', 'risk', 'jurisdiction', 'disclosure', 'undertaking', 'expenses', 'returnHearing', 'custody'];
  return keys.filter(k => !d[k].trim());
}

// Single-asset illustrative models. Integer minor units prevent monetary rounding drift.
export interface LedgerEntry { kind: 'claimant' | 'other' | 'withdrawal'; amount: number; ref: string }
export interface TracingRow { ref: string; kind: LedgerEntry['kind']; amount: number; balance: number; libr: number; proportional: number }
export interface TracingResult { rows: TracingRow[]; balance: number; contributions: number; libr: number; proportional: number }
export function parseMinorUnits(value: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) throw new Error('Use a non-negative amount with at most two decimal places.');
  const [whole = '0', fraction = ''] = value.trim().split('.');
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(n)) throw new Error('Amount exceeds the supported range.');
  return n;
}
export function traceLedger(entries: LedgerEntry[]): TracingResult {
  let balance = 0, libr = 0, proportional = 0, contributions = 0;
  const rows: TracingRow[] = [];
  for (const e of entries) {
    if (!Number.isSafeInteger(e.amount) || e.amount <= 0) throw new Error('Every ledger amount must be a positive integer in minor units.');
    if (!e.ref.trim()) throw new Error('Every ledger entry needs a source reference.');
    if (e.kind === 'withdrawal') {
      if (e.amount > balance) throw new Error('Withdrawal exceeds the preceding balance.');
      const after = balance - e.amount;
      proportional = balance ? Number((BigInt(proportional) * BigInt(after)) / BigInt(balance)) : 0;
      balance = after;
      libr = Math.min(libr, balance);
    } else {
      if (!Number.isSafeInteger(balance + e.amount) || !Number.isSafeInteger(contributions + e.amount)) throw new Error('Ledger exceeds the supported range.');
      balance += e.amount;
      if (e.kind === 'claimant') { contributions += e.amount; libr += e.amount; proportional += e.amount; }
    }
    rows.push({ ...e, balance, libr, proportional });
  }
  return { rows, balance, contributions, libr, proportional };
}
export const minorText = (n: number) => (n / 100).toFixed(2);
export function servicePayload(d: InjunctionDetails, packageHash: string) {
  let url: URL;
  try { url = new URL(d.orderUrl); } catch { throw new Error('Provide a valid HTTPS document URL.'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Document URL must use HTTPS without embedded credentials.');
  if (!d.wallet.trim() || !d.chain.trim()) throw new Error('Provide the target wallet and chain.');
  return {
    schema: 'probata.service-draft/1', status: 'DRAFT_NOT_DISPATCHED',
    chain: d.chain.trim(), target: d.wallet.trim(), documentUrl: url.href,
    evidencePackageHash: packageHash, authority: d.serviceAuthority.trim() || 'NOT PROVIDED',
    warning: 'Metadata only. No token minted, transaction sent, document served or court authority verified. A hash does not authenticate a court order.',
  };
}
export function buildInjunctionDraft(p: EvidencePackage, d: InjunctionDetails, kind: DraftKind, tracing: TracingResult, asset: string): string {
  const fill = (x: string) => x.trim() || '[NOT PROVIDED — legal review required]';
  const common = `# DRAFT — ${kind === 'freezing' ? 'Freezing injunction preparation' : kind === 'service' ? 'Alternative-service preparation' : 'Illustrative tracing schedule'}: ${p.caseRef}

UNSIGNED PREPARATION ONLY. Not a court order, service certificate, determination of entitlement or automatic enforcement. Current rules, model orders and case-specific legal advice must be checked. No assets are frozen and no blockchain transaction is sent.

## Evidence anchor
Package: ${p.packageId} (${p.classification})
Generated: ${p.generatedAt}
Dataset SHA-256: ${p.auditTrail.datasetHash}
Package SHA-256: ${p.auditTrail.packageHash}
Sources: ${p.auditTrail.dataSources.map(s => `${s.venue}: ${s.source} (${s.mode})`).join('; ')}
${p.technicalAppendix.limitations.map(l => `- ${l}`).join('\n')}
An anomaly score does not establish fraud, ownership, recoverable loss or jurisdiction. A hash detects alterations, not truth, complete custody or trusted collection time.
Custody supplied: ${fill(d.custody)}

## Parties
Applicant: ${fill(d.applicant)}
Respondent: ${fill(d.respondent)}
Jurisdiction and service-out basis: ${fill(d.jurisdiction)}
`;
  const body = kind === 'freezing' ? `
## Application and proposed terms for counsel review
Court / division: ${fill(d.court)}
Substantive claim and supporting evidence: ${fill(d.claim)}
Proposed maximum restrained amount and valuation basis: ${fill(d.amount)}
Assets and ownership / control evidence: ${fill(d.assets)}
Evidence of risk of unjustified dissipation: ${fill(d.risk)}
Proposed disclosure scope and recipient: ${fill(d.disclosure)}
Applicant cross-undertaking and ability to meet it: ${fill(d.undertaking)}
Proposed ordinary living / business expenses and legal-cost exceptions: ${fill(d.expenses)}
Return hearing and duration: ${fill(d.returnHearing)}

## Mandatory human review checklist
- Check the current CPR Part 25 freezing-injunction provisions and applicable court model order; this is a preparation schedule, not that model order.
- Assess substantive claim, good arguable case, dissipation risk, jurisdiction, proportionality and full and frank disclosure where applicable.
- Insert the approved model penal notice and precise operative wording only after legal review. No automatic penal notice or signature is issued.
- Set case-specific expense exceptions, undertaking, return date, third-party protections and overseas effects. There is no universal £500 weekly allowance.
- Consider any Norwich Pharmacal or Bankers Trust disclosure application separately; entitlement and recipient obligations are not automatic.
- Court approval is required; a worldwide freezing order does not itself transfer ownership or create an asset freeze in every foreign jurisdiction.
` : kind === 'service' ? `
## Proposed alternative-service application
Target wallet: ${fill(d.wallet)}
Chain / network: ${fill(d.chain)}
Document URL (unverified): ${fill(d.orderUrl)}
Reason this method is likely to bring documents to the respondent's attention: ${fill(d.serviceReason)}
Court authority / order reference and permitted method: ${fill(d.serviceAuthority)}

## Service safeguards
CPR 6.15 concerns alternative service of a claim form; check CPR 6.27 for other documents and the applicable service-out rules. D’Aloia is fact-specific, not blanket permission to serve every wallet by NFT.
Obtain the necessary court authorization and verify the wallet link, exact documents, privacy protections, approved method and any required additional service.
No NFT is minted or dispatched. After authorized service, a human must record the actual transaction reference, network, time, documents and any additional method, and prepare the appropriate service evidence. This draft certifies none of those facts.
` : `
## User-supplied ledger — ${fill(asset)}
These entries are not imported from public trades and are not verified chain transfers. Chronological input order is assumed. Single asset, two decimal places, no exchange-rate changes, fees, substitutions or competing claimants. Identify complete opening funds and every movement.

| Source reference | Movement | Amount | Balance | LIBR-style remaining amount | Proportional-depletion remaining amount |
|---|---|---:|---:|---:|---:|
${tracing.rows.map(r => `| ${r.ref.replaceAll('|', '/').replaceAll('\n', ' ')} | ${r.kind} | ${minorText(r.amount)} | ${minorText(r.balance)} | ${minorText(r.libr)} | ${minorText(r.proportional)} |`).join('\n')}

Claimant-designated deposits: ${minorText(tracing.contributions)}
Remaining balance: ${minorText(tracing.balance)}
LIBR-style model: ${minorText(tracing.libr)}
Proportional-depletion model: ${minorText(tracing.proportional)}

LIBR-style assumes withdrawals consume other funds first; subsequent other deposits do not replenish an exhausted claimant amount. Proportional depletion allocates each withdrawal proportionately, rounding down to minor units at each withdrawal. Foskett illustrates proprietary tracing into substituted property; it does not prescribe this generic ledger algorithm for every mixed account. Neither result is exact damages, a legally determined entitlement or a court-approved restitution award. Competing claims, legal presumptions and asset substitutions require expert advice.
`;
  return `${common}${body}\n## Official sources for review\n${INJUNCTION_SOURCES.map(s => `- ${s.title}: ${s.url}`).join('\n')}\n\n## Legal adoption and signature\nPENDING QUALIFIED HUMAN REVIEW — no declaration or signature generated.\n`;
}