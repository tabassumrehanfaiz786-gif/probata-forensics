import { Scale, FileText } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { evaluateAlternatives, MAR13_SOURCE } from '@/lib/forge/adversarial';
import { useForge } from '@/lib/forge/store';
export function Alternatives({caseRef}:{caseRef:string}) {
 const {scenarioOf}=useForge(); const s=scenarioOf(caseRef); if(!s)return null;
 const hs=evaluateAlternatives(s);
 return <section className="space-y-5"><header><div className="flex items-center gap-2"><Scale className="h-5 w-5 text-primary"/><h2 className="text-lg font-semibold">Alternative-hypothesis assessment</h2></div><p className="mt-2 text-sm text-muted-foreground">{s.live?'Real public-tape snapshot':'Synthetic benchmark'} · Descriptive compatibility checks, not statistical exclusion or proof of intent.</p></header>
 <div className="grid gap-4 lg:grid-cols-3">{hs.map(h=><article key={h.id} className="rounded-md border border-border bg-card p-4"><span className={h.status==='compatible'?'text-xs text-success':'text-xs text-alert'}>{h.status==='compatible'?'Compatible — not established':'Inconclusive'}</span><h3 className="mt-2 font-semibold">{h.title}</h3><ul className="mt-3 space-y-2 text-sm text-muted-foreground">{h.observations.map(o=><li key={o}>{o}</li>)}</ul><h4 className="mt-4 text-xs font-semibold">Evidence still required</h4><ul className="mt-2 list-disc space-y-2 pl-4 text-sm">{h.missing.map(m=><li key={m}>{m}</li>)}</ul><p className="mt-4 break-all font-mono text-[10px] text-muted-foreground">Record references: {h.refs.join(', ')||'None available'}</p></article>)}</div>
 <p className="border-l-2 border-alert pl-3 text-sm text-muted-foreground">UK MAR Article 13 is not a general hedging or market-making defence: the relevant exception requires legitimate reasons and conformity with an established accepted market practice, within applicable instrument and conduct scope. No accepted-market-practice determination is made here. <a className="text-primary underline" href={MAR13_SOURCE} target="_blank" rel="noreferrer">Official Article 13</a></p>
 <Button asChild variant="outline"><Link to="/expert/$caseId" params={{caseId:caseRef}}><FileText/>Expert-report draft</Link></Button></section>;
}
