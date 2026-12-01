import type { EvidencePackage } from './evidence';
import type { Hypothesis } from './adversarial';
export const EXPERT_SOURCES = [
 {title:'CPR Part 35 — Experts and assessors',url:'https://www.justice.gov/courts/procedure-rules/civil/rules/part35'},
 {title:'Practice Direction 35 — Experts and assessors',url:'https://www.justice.gov/courts/procedure-rules/civil/rules/part35/pd_part35'},
];
export interface ExpertDetails { name:string; qualifications:string; instructions:string; conflicts:string; custody:string; opinion:string }
export function expertGaps(d:ExpertDetails):string[] {
 return (Object.keys(d) as (keyof ExpertDetails)[]).filter(k=>!d[k].trim());
}
export function buildExpertDraft(p:EvidencePackage,d:ExpertDetails,h:Hypothesis[]):string {
 const fill=(s:string)=>s.trim() || '[NOT PROVIDED — expert review required]';
 return `# DRAFT — Expert report: ${p.caseRef}

Not signed, not certified CPR-compliant, and not a determination of admissibility. An appropriately qualified independent expert must verify, adopt and sign their own report; applicable court directions and current rules must be checked.

## 1. Expert identity and qualifications
${fill(d.name)}\n\n${fill(d.qualifications)}

## 2. Instructions and scope
${fill(d.instructions)}

## 3. Independence and duty
The expert's duty to help the court on matters within their expertise overrides any obligation to the instructing or paying party (CPR 35.3). This software cannot make that declaration on an expert's behalf.
Conflicts / relationships: ${fill(d.conflicts)}

## 4. Materials and provenance
Evidence package: ${p.packageId} (${p.classification})
Generated: ${p.generatedAt}
Sources: ${p.auditTrail.dataSources.map(s=>`${s.venue}: ${s.source} — ${s.mode}`).join('; ')}
Dataset SHA-256: ${p.auditTrail.datasetHash}
Package SHA-256: ${p.auditTrail.packageHash}
Hashes detect changes to the hashed material; they do not establish source truth or complete custody.

## 5. Method, findings and limitations
Detector version: ${p.auditTrail.detectorVersion}
${p.executiveSummary.summary}
Score: ${p.executiveSummary.confidence}/100 — heuristic score, not a probability of guilt or a validated error rate.
${p.technicalAppendix.limitations.map(l=>`- ${l}`).join('\n')}
Field error rate: not established by the small synthetic benchmark.

## 6. Alternative explanations
${h.map(x=>`### ${x.title} — ${x.status}\n${x.observations.join('\n')}\nMissing: ${x.missing.join('; ')}\nReferences: ${x.refs.join(', ') || 'none'}`).join('\n\n')}
No alternative explanation is statistically ruled out by these descriptive checks.

## 7. Source-linked chronology
${p.timeline.map(t=>`- ${t.ts}: ${t.label} — ${t.detail} [${t.evidenceRef || 'no evidence reference'}]`).join('\n')}

## 8. Custody schedule and outstanding gaps
${fill(d.custody)}
Record collector, collection date/time/timezone, acquisition method, original location, transfers/recipients, storage controls, transformations and verification results. Package audit actions are not a complete custody history.
${p.auditTrail.events.map(e=>`- ${e.ts}: ${e.role}; ${e.action}; ${e.detail}`).join('\n')}

## 9. Expert opinion and range of opinion
${fill(d.opinion)}
Explain uncertainty, any range of reasonable opinion, material facts outside personal knowledge and who performed examinations or measurements.

## 10. Declarations, statement of truth and signature
PENDING EXPERT REVIEW. Insert the current applicable PD35 declarations and statement of truth only after the expert has reviewed the complete report. No signature or certification is generated.
Date: __________  Signature: __________

## Official rules
${EXPERT_SOURCES.map(s=>`- ${s.title}: ${s.url}`).join('\n')}
`;
}
