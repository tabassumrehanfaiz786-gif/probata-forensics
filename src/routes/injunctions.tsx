import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Download, FileCheck, Gavel, Plus, Printer, Scale, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useForge } from '@/lib/forge/store';
import { downloadText, sha256 } from '@/lib/forge/evidence';
import { buildInjunctionDraft, EMPTY_INJUNCTION, INJUNCTION_SOURCES, injunctionGaps, minorText, parseMinorUnits, servicePayload, traceLedger, type DraftKind, type InjunctionDetails, type LedgerEntry } from '@/lib/forge/injunctions';

export const Route = createFileRoute('/injunctions')({
  validateSearch: (s: Record<string, unknown>): { caseId?: string } => typeof s['caseId'] === 'string' ? { caseId: s['caseId'] } : {},
  head: () => ({ meta: [
    { title: 'Injunction & tracing workspace · Probata Forensics' },
    { name: 'description', content: 'Case-linked freezing injunction and alternative-service preparation, illustrative tracing models and source-linked evidence exports.' },
    { property: 'og:title', content: 'Injunction & tracing workspace · Probata Forensics' },
    { property: 'og:description', content: 'Human-reviewed legal preparation with explicit jurisdiction, service and tracing limitations.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: Injunctions,
});

function Injunctions() {
  const { detections, ready } = useForge();
  const { caseId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const selected = caseId ?? detections[0]?.caseRef;
  return <div className="injunction-workspace space-y-6 p-4 md:p-6">
    <header className="no-print flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
      <div><div className="flex items-center gap-2 text-sm text-primary"><Gavel className="h-4 w-4" />Chancery preparation · Pillar 1</div><h1 className="mt-2 text-2xl font-semibold">Injunctions & equitable tracing</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Unsigned drafts only. Court authorization and qualified legal review remain essential; no assets are frozen or documents served.</p></div>
      <label className="grid w-full gap-2 text-sm sm:w-72">Evidence case<select aria-label="Evidence case" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selected ?? ''} onChange={e => void navigate({ search: { caseId: e.target.value } })}>{detections.map(d => <option key={d.caseRef} value={d.caseRef}>{d.caseRef} · {d.pair}</option>)}</select></label>
    </header>
    {selected && detections.some(d => d.caseRef === selected) ? <Preparation key={selected} caseId={selected} /> : <p className="text-muted-foreground">{ready ? 'Case unavailable. Select an existing evidence case.' : 'Loading cases…'}</p>}
  </div>;
}

const freezingFields: { key: keyof InjunctionDetails; label: string }[] = [
  { key: 'court', label: 'Court / division' }, { key: 'claim', label: 'Substantive claim and supporting evidence' },
  { key: 'amount', label: 'Proposed maximum amount, currency and valuation basis' }, { key: 'assets', label: 'Assets and ownership / control evidence' },
  { key: 'risk', label: 'Evidence of risk of unjustified dissipation' }, { key: 'jurisdiction', label: 'Jurisdiction and service-out basis' },
  { key: 'disclosure', label: 'Proposed disclosure scope and recipient' }, { key: 'undertaking', label: 'Cross-undertaking and ability to meet it' },
  { key: 'expenses', label: 'Proposed expense exceptions and legal costs' }, { key: 'returnHearing', label: 'Return hearing and duration' },
];
const serviceFields: { key: keyof InjunctionDetails; label: string }[] = [
  { key: 'wallet', label: 'Target wallet / identifier' }, { key: 'chain', label: 'Chain / network' },
  { key: 'orderUrl', label: 'HTTPS document URL (unverified)' }, { key: 'serviceReason', label: 'Why this method would reach the respondent' },
  { key: 'serviceAuthority', label: 'Court authority / order reference and permitted method' }, { key: 'jurisdiction', label: 'Jurisdiction and service-out basis' },
];

function Preparation({ caseId }: { caseId: string }) {
  const { scenarioOf, buildPackage, log } = useForge();
  const scenario = scenarioOf(caseId);
  const [details, setDetails] = useState<InjunctionDetails>({ ...EMPTY_INJUNCTION });
  const [kind, setKind] = useState<DraftKind>('freezing');
  const [asset, setAsset] = useState('GBP');
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [movement, setMovement] = useState<LedgerEntry['kind']>('claimant');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [draft, setDraft] = useState('');
  const [hash, setHash] = useState('');
  const [payload, setPayload] = useState('');
  const [busy, setBusy] = useState(false);
  const tracing = traceLedger(ledger);
  const invalidate = () => { setDraft(''); setHash(''); setPayload(''); };
  const edit = (key: keyof InjunctionDetails, value: string) => { setDetails(d => ({ ...d, [key]: value })); invalidate(); };
  const field = (key: keyof InjunctionDetails, label: string, multiline = true) => <label key={key} className="grid gap-2 text-sm"><span>{label}</span>{multiline ? <Textarea rows={3} value={details[key]} onChange={e => edit(key, e.target.value)} /> : <Input value={details[key]} onChange={e => edit(key, e.target.value)} />}</label>;
  const add = () => {
    try {
      const next = [...ledger, { kind: movement, amount: parseMinorUnits(amount), ref: reference.trim() }];
      traceLedger(next); setLedger(next); setAmount(''); setReference(''); invalidate();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Invalid ledger entry'); }
  };
  const remove = (index: number) => {
    try { const next = ledger.filter((_, i) => i !== index); traceLedger(next); setLedger(next); invalidate(); }
    catch { toast.error('Removing this entry would leave a withdrawal without sufficient preceding funds. Remove later withdrawals first.'); }
  };
  const generate = async () => {
    if (kind === 'tracing' && (!ledger.length || !asset.trim())) { toast.error('Add a sourced ledger and specify its asset first.'); return; }
    setBusy(true);
    try {
      const p = await buildPackage(caseId);
      if (!p) throw new Error('Case unavailable');
      const metadata = kind === 'service' ? JSON.stringify(servicePayload(details, p.auditTrail.packageHash), null, 2) : '';
      const text = buildInjunctionDraft(p, details, kind, tracing, asset);
      const digest = await sha256(text);
      setDraft(text); setHash(digest); setPayload(metadata);
      log('Injunction preparation generated', caseId, `${kind} DRAFT · sha256 ${digest}`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not prepare draft'); }
    finally { setBusy(false); }
  };
  const download = (format: 'md' | 'json') => {
    const text = format === 'md' ? draft + `\nDraft SHA-256: ${hash}\n` : JSON.stringify({ schema: 'probata.injunction-draft/1', kind, caseId, status: 'UNSIGNED_DRAFT', draft, draftHash: hash, details, asset, tracing, serviceMetadata: payload ? JSON.parse(payload) as unknown : null }, null, 2);
    downloadText(`${caseId}-${kind}-DRAFT.${format}`, text, format === 'md' ? 'text/markdown' : 'application/json');
    log('Injunction preparation exported', caseId, `${kind} ${format} DRAFT · sha256 ${hash}`);
  };
  return <>
    <div className="no-print space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><Link to="/cases/$caseId" params={{ caseId }} className="text-primary underline">{caseId} · return to investigation</Link><span className={scenario?.live ? 'text-success' : 'text-alert'}>{scenario?.live ? 'Real public tape · participant identity unavailable' : 'Synthetic benchmark · not a real allegation'}</span></div>
      <div className="grid gap-4 border-b border-border pb-5 md:grid-cols-2">{field('applicant', 'Applicant', false)}{field('respondent', 'Respondent', false)}<div className="md:col-span-2">{field('custody', 'Custody, acquisition method, source verification and transfers')}</div></div>
      <Tabs value={kind} onValueChange={v => { if (v === 'freezing' || v === 'service' || v === 'tracing') { setKind(v); invalidate(); } }}>
        <TabsList className="h-auto w-full flex-wrap justify-start"><TabsTrigger value="freezing">Freezing application</TabsTrigger><TabsTrigger value="service">Alternative service</TabsTrigger><TabsTrigger value="tracing">Tracing ledger</TabsTrigger></TabsList>
        <TabsContent value="freezing" className="mt-5 space-y-5"><p className="text-sm text-muted-foreground">CPR Part 25 preparation schedule, not the approved court model order. Expense allowances and proposed terms are case-specific.</p><div className="grid gap-4 md:grid-cols-2">{freezingFields.map(f => field(f.key, f.label))}</div></TabsContent>
        <TabsContent value="service" className="mt-5 space-y-5"><p className="text-sm text-alert">D’Aloia does not grant blanket NFT-service permission. Metadata is not dispatched; authority and actual service must be independently verified.</p><div className="grid gap-4 md:grid-cols-2">{serviceFields.map(f => field(f.key, f.label, !['wallet', 'chain', 'orderUrl'].includes(f.key)))}</div></TabsContent>
        <TabsContent value="tracing" className="mt-5 space-y-5">
          <p className="max-w-4xl text-sm text-muted-foreground">User-supplied chronological ledger; no ownership inferred from exchange trades. Include opening funds. One asset, two decimal places. LIBR-style and proportional-depletion models are illustrations, not determined restitution or damages.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[100px_180px_150px_1fr_auto]">
            <label className="grid gap-2 text-sm">Asset<Input aria-label="Ledger asset" value={asset} onChange={e => { setAsset(e.target.value); invalidate(); }} /></label>
            <label className="grid gap-2 text-sm">Movement<select aria-label="Movement" className="h-10 rounded-md border border-input bg-background px-2" value={movement} onChange={e => { const v = e.target.value; if (v === 'claimant' || v === 'other' || v === 'withdrawal') setMovement(v); }}><option value="claimant">Claimant deposit</option><option value="other">Other deposit</option><option value="withdrawal">Withdrawal</option></select></label>
            <label className="grid gap-2 text-sm">Amount<Input aria-label="Ledger amount" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
            <label className="grid gap-2 text-sm">Source reference<Input aria-label="Ledger source reference" value={reference} onChange={e => setReference(e.target.value)} /></label>
            <Button className="self-end" onClick={add}><Plus className="h-4 w-4" />Add entry</Button>
          </div>
          <div className="overflow-x-auto border-y border-border"><table className="w-full min-w-[620px] text-sm"><thead className="text-left text-muted-foreground"><tr>{['Source / movement', 'Amount', 'Balance', 'LIBR-style', 'Proportional', ''].map((h, i) => <th key={i} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody>{tracing.rows.map((r, i) => <tr key={i} className="border-t border-border"><td className="max-w-64 break-words p-3">{r.ref}<div className="text-xs text-muted-foreground">{r.kind}</div></td><td className="p-3 font-mono">{minorText(r.amount)}</td><td className="p-3 font-mono">{minorText(r.balance)}</td><td className="p-3 font-mono text-primary">{minorText(r.libr)}</td><td className="p-3 font-mono text-alert">{minorText(r.proportional)}</td><td className="p-2"><Button variant="ghost" size="icon" aria-label={`Remove entry ${i + 1}`} title="Remove entry" onClick={() => remove(i)}><Trash2 className="h-4 w-4" /></Button></td></tr>)}</tbody></table>{!ledger.length && <p className="p-5 text-sm text-muted-foreground">No ledger entries supplied.</p>}</div>
          <div className="grid gap-4 border-b border-border pb-5 sm:grid-cols-3">{[['Remaining balance', tracing.balance], ['LIBR-style model', tracing.libr], ['Proportional-depletion model', tracing.proportional]].map(([label, value]) => <div key={label}><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 font-mono text-xl">{minorText(Number(value))} <span className="text-xs text-muted-foreground">{asset}</span></div></div>)}</div>
          <p className="text-xs text-muted-foreground">LIBR-style: other funds depleted first, with no replenishment by later other deposits. Proportional: each withdrawal reduces both shares; rounded down per step. Foskett does not mandate this proportional algorithm for every mixed account.</p>
        </TabsContent>
      </Tabs>
      <div className="space-y-3 border-t border-border pt-5"><p className="text-sm text-alert">{kind === 'tracing' ? `${ledger.length} sourced entries · entitlement unverified` : `${injunctionGaps(details, kind).length} preparation fields outstanding`} · Legal adoption and signature always pending</p><div className="flex flex-wrap gap-2"><Button onClick={() => void generate()} disabled={busy}><FileCheck className="h-4 w-4" />{busy ? 'Preparing…' : 'Prepare draft'}</Button><Button variant="outline" disabled={!draft} onClick={() => download('md')}><Download className="h-4 w-4" />Markdown</Button><Button variant="outline" disabled={!draft} onClick={() => download('json')}><Download className="h-4 w-4" />JSON</Button><Button variant="outline" disabled={!draft} onClick={() => window.print()}><Printer className="h-4 w-4" />Print / PDF</Button></div></div>
      <section className="border-t border-border pt-5"><h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Scale className="h-4 w-4 text-primary" />Official sources for legal review</h2><ul className="space-y-2">{INJUNCTION_SOURCES.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="text-xs text-primary underline">{s.title}</a></li>)}</ul></section>
    </div>
    {draft && <section aria-label="Prepared legal draft" className="mt-6 min-w-0 border-t border-border pt-6"><pre className="whitespace-pre-wrap break-words font-serif text-sm leading-7">{draft}</pre><p className="mt-5 break-all font-mono text-xs text-muted-foreground">Draft SHA-256: {hash}</p>{payload && <div className="no-print mt-5"><h2 className="text-sm font-semibold">Undispatched service metadata</h2><pre className="mt-2 whitespace-pre-wrap break-all font-mono text-xs text-muted-foreground">{payload}</pre></div>}</section>}
  </>;
}