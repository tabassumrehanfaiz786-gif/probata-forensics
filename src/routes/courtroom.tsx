import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, FileCheck, Gavel, RotateCcw, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useForge } from '@/lib/forge/store';
import { downloadText, sha256 } from '@/lib/forge/evidence';
import { buildTrialReview, COURTROOM_SOURCES, EMPTY_TRIAL_NOTES, trialIssues, trialMarkdown, type TrialNotes, type TrialPerspective, type TrialReview } from '@/lib/forge/courtroom';

export const Route = createFileRoute('/courtroom')({
  validateSearch: (s: Record<string, unknown>): { caseId?: string } => typeof s['caseId'] === 'string' ? { caseId: s['caseId'] } : {},
  head: () => ({ meta: [
    { title: 'Adversarial trial simulator · Probata Forensics' },
    { name: 'description', content: 'Case-linked claimant and defence submissions, documentary evidence challenges and unsigned review exports.' },
    { property: 'og:title', content: 'Adversarial trial simulator · Probata Forensics' },
    { property: 'og:description', content: 'Stress-test forensic evidence with source-linked preparation questions, contrary explanations and explicit limitations.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: Courtroom,
});

function Courtroom() {
  const { detections, ready } = useForge();
  const { caseId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const selected = caseId ?? detections[0]?.caseRef;
  return <div className="space-y-6 p-4 md:p-6">
    <header className="flex flex-wrap items-start justify-between gap-5 border-b border-border pb-5">
      <div className="min-w-0 max-w-3xl"><div className="flex items-center gap-2 text-sm text-primary"><Gavel className="h-4 w-4" />Adversarial evidence review</div><h1 className="mt-2 font-serif text-2xl font-semibold">Digital trial simulator</h1><p className="mt-2 text-sm text-muted-foreground">Unsigned research simulation. No judicial judgment, admissibility ruling or liability finding. Notes remain in this session until exported.</p></div>
      <label className="grid w-full gap-2 text-sm sm:w-72">Evidence case<select aria-label="Evidence case" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selected ?? ''} onChange={e => void navigate({ search: { caseId: e.target.value } })}>{detections.map(d => <option key={d.caseRef} value={d.caseRef}>{d.caseRef} · {d.pair}</option>)}</select></label>
    </header>
    {selected && detections.some(d => d.caseRef === selected) ? <Hearing key={selected} caseId={selected} /> : <p className="text-muted-foreground">{ready ? 'Case unavailable. Select an existing case.' : 'Loading cases…'}</p>}
  </div>;
}

const STAGES = ['Opening', 'Challenge', 'Response', 'Review'] as const;
const PERSPECTIVES: { id: TrialPerspective; label: string }[] = [{ id: 'claimant', label: 'Claimant' }, { id: 'defence', label: 'Defence' }, { id: 'bench', label: 'Bench questions' }];
function Hearing({ caseId }: { caseId: string }) {
  const { detections, scenarioOf, buildPackage } = useForge();
  const d = detections.find(v => v.caseRef === caseId);
  const scenario = scenarioOf(caseId);
  const [notes, setNotes] = useState<TrialNotes>({ ...EMPTY_TRIAL_NOTES });
  const [evidenceRef, setEvidenceRef] = useState(d?.evidence[0]?.ref ?? '');
  const [stage, setStage] = useState(0);
  const [perspective, setPerspective] = useState<TrialPerspective>('claimant');
  const [prepared, setPrepared] = useState<{ review: TrialReview; hash: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const issues = trialIssues(notes);
  const record = d?.evidence.find(r => r.ref === evidenceRef);
  const invalidate = () => { revision.current += 1; setPrepared(null); };
  const edit = (key: keyof TrialNotes, value: string) => { invalidate(); setNotes(n => ({ ...n, [key]: value })); };
  const reset = () => { invalidate(); setNotes({ ...EMPTY_TRIAL_NOTES }); setStage(0); setPerspective('claimant'); };
  const move = (next: number) => { setStage(next); setPerspective(next === 0 || next === 2 ? 'claimant' : next === 1 ? 'defence' : 'bench'); };
  const prepare = async () => {
    if (!scenario) return;
    const current = revision.current;
    setBusy(true);
    try {
      const p = await buildPackage(caseId);
      if (!p) throw new Error('Case unavailable.');
      const review = buildTrialReview(p, scenario, notes, evidenceRef);
      const hash = await sha256(JSON.stringify(review));
      if (revision.current !== current) { toast.info('Evidence or notes changed. Prepare a fresh review.'); return; }
      setPrepared({ review, hash }); move(3);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Review could not be prepared.'); }
    finally { setBusy(false); }
  };
  const exportReview = (format: 'json' | 'md') => {
    if (!prepared) return;
    const text = format === 'json' ? JSON.stringify({ review: prepared.review, reviewHash: prepared.hash }, null, 2) : trialMarkdown(prepared.review) + `\nReview SHA-256 (JSON review object): ${prepared.hash}\n`;
    downloadText(`${caseId}-trial-UNSIGNED.${format}`, text, format === 'json' ? 'application/json' : 'text/markdown');
  };
  if (!d || !scenario) return <p className="text-muted-foreground">Case data unavailable.</p>;
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><Link to="/cases/$caseId" params={{ caseId }} className="text-primary underline">{caseId} · investigation</Link><span className={scenario.live ? 'text-success' : 'text-alert'}>{scenario.live ? 'Real public tape · anonymous participants' : 'Synthetic benchmark · not a real allegation'}</span></div>
    <nav aria-label="Hearing stages" className="grid grid-cols-2 gap-2 border-b border-border pb-5 sm:grid-cols-4">{STAGES.map((name, i) => <Button key={name} variant={stage === i ? 'secondary' : 'ghost'} onClick={() => move(i)} aria-current={stage === i ? 'step' : undefined} className="justify-start"><span className="font-mono text-primary">0{i + 1}</span>{name}</Button>)}</nav>
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
      <section className="min-w-0 space-y-5" aria-label="Hearing submissions">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-serif text-xl">{STAGES[stage]} submissions</h2><span className="text-xs text-muted-foreground">Investigator-authored · not AI-generated</span></div>
        <Tabs value={perspective} onValueChange={v => { if (v === 'claimant' || v === 'defence' || v === 'bench') setPerspective(v); }}><TabsList className="h-auto flex-wrap justify-start">{PERSPECTIVES.map(p => <TabsTrigger key={p.id} value={p.id}>{p.label}</TabsTrigger>)}</TabsList></Tabs>
        {perspective !== 'bench' ? <label className="grid gap-3 text-sm"><span>{perspective === 'claimant' ? 'Claimant submission & response' : 'Defence submission & objections'}</span><Textarea aria-label={perspective === 'claimant' ? 'Claimant submission & response' : 'Defence submission & objections'} rows={8} value={notes[perspective]} onChange={e => edit(perspective, e.target.value)} /><span className="text-xs text-muted-foreground">{perspective === 'claimant' ? 'Allegations remain disputed; detector scores do not establish intent.' : 'Alternative explanations remain open; absence of supporting data does not exclude a defence.'}</span></label> : <div className="space-y-5">{issues.map(i => <div key={i.id} className="border-l-2 border-primary/40 pl-4"><h3 className="text-sm font-semibold">{i.title}</h3><p className="mt-2 text-sm text-muted-foreground">{i.question}</p><a className="mt-2 inline-block text-xs text-primary underline" href={i.sourceUrl} target="_blank" rel="noreferrer">Official legal source</a></div>)}</div>}
        <div className="flex flex-wrap gap-2 border-t border-border pt-4"><Button variant="outline" size="icon" aria-label="Previous stage" title="Previous stage" disabled={stage === 0} onClick={() => move(stage - 1)}><ArrowLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Next stage" title="Next stage" disabled={stage === 3} onClick={() => move(stage + 1)}><ArrowRight className="h-4 w-4" /></Button><Button variant="ghost" onClick={reset}><RotateCcw className="h-4 w-4" />Reset hearing</Button></div>
      </section>
      <aside className="min-w-0 space-y-4 border-t border-border pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Scale className="h-4 w-4 text-primary" />Selected exhibit</h2>
        <label className="grid gap-2 text-sm">Evidence reference<select aria-label="Evidence reference" className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-2" value={evidenceRef} onChange={e => { invalidate(); setEvidenceRef(e.target.value); }}>{[...new Set(d.evidence.map(r => r.ref))].map(ref => <option key={ref} value={ref}>{ref}</option>)}</select></label>
        {record ? <dl className="space-y-3 break-words text-sm"><div><dt className="text-xs text-muted-foreground">Type / UTC timestamp</dt><dd>{record.type} · {new Date(record.ts).toISOString()}</dd></div><div><dt className="text-xs text-muted-foreground">Reference</dt><dd className="break-all font-mono text-xs text-primary">{record.ref}</dd></div><div><dt className="text-xs text-muted-foreground">Record note</dt><dd>{record.note}</dd></div></dl> : <p className="text-sm text-muted-foreground">No evidence record available.</p>}
        <p className="border-t border-border pt-4 text-sm text-alert">{issues.filter(i => i.status === 'not_supplied').length} / 4 preparation fields unanswered</p><p className="text-xs text-muted-foreground">This count measures missing notes only, not case strength, admissibility or success probability.</p>
      </aside>
    </div>
    <section className="space-y-4 border-t border-border pt-6" aria-label="Review preparation"><h2 className="font-serif text-xl">Evidence preparation record</h2><div className="grid gap-5 md:grid-cols-2">{issues.map(i => <label key={i.id} className="grid gap-2 text-sm"><span>{i.title} <span className="text-xs text-muted-foreground">· {i.status === 'not_supplied' ? 'not supplied' : 'unverified note'}</span></span><Textarea aria-label={i.title} rows={3} value={notes[i.id as 'document' | 'custody' | 'scope' | 'expert']} onChange={e => edit(i.id as 'document' | 'custody' | 'scope' | 'expert', e.target.value)} /></label>)}</div>
      <div className="flex flex-wrap gap-2"><Button onClick={() => void prepare()} disabled={busy || !record}><FileCheck className="h-4 w-4" />{busy ? 'Preparing…' : 'Prepare review'}</Button><Button variant="outline" disabled={!prepared} onClick={() => exportReview('json')}><Download className="h-4 w-4" />JSON</Button><Button variant="outline" disabled={!prepared} onClick={() => exportReview('md')}><Download className="h-4 w-4" />Markdown</Button></div>
    </section>
    {prepared && <section aria-label="Prepared trial review" className="min-w-0 space-y-5 border-t border-border pt-6"><h2 className="font-serif text-xl">Unsigned review record</h2>{prepared.review.turns.map(t => <div key={t.perspective} className="border-l-2 border-primary/40 pl-4"><h3 className="text-sm font-semibold">{t.title}</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm">{t.text}</p><p className="mt-2 break-all font-mono text-xs text-muted-foreground">Exhibit: {t.refs.join(', ')}</p></div>)}<h3 className="text-sm font-semibold">Alternative hypotheses remain open</h3>{prepared.review.alternatives.map(a => <div key={a.id} className="border-t border-border pt-3"><h4 className="text-sm font-medium">{a.title} · {a.status}</h4><p className="mt-1 text-sm text-muted-foreground">{a.observations.join(' ')}</p><p className="mt-2 text-xs text-alert">Missing: {a.missing.join('; ')}</p></div>)}<ul className="space-y-2 text-xs text-muted-foreground">{prepared.review.limitations.map(l => <li key={l}>{l}</li>)}</ul><div className="space-y-2 break-all font-mono text-xs text-muted-foreground"><p>Package SHA-256: {prepared.review.evidencePackageHash}</p><p>Dataset SHA-256: {prepared.review.datasetHash}</p><p>Review SHA-256: {prepared.hash}</p></div></section>}
    <section className="space-y-3 border-t border-border pt-5"><h2 className="text-sm font-semibold">Official sources for qualified review</h2>{COURTROOM_SOURCES.map(s => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="block text-xs text-primary underline">{s.title}</a>)}</section>
  </>;
}