import type { EvidencePackage } from "./evidence";
import type { Scenario } from "./types";

export const ACCOUNTABILITY_SOURCES = [
  {
    id: "attribution",
    title: "Jetivia v Bilta [2015] UKSC 23 · attribution context and discussion of Meridian",
    url: "https://supremecourt.uk/cases/uksc-2013-0206",
    scope:
      "Attribution depends on the purpose and context of the particular legal rule; it is not automatic veil-piercing.",
  },
  {
    id: "smcr",
    title: "FCA · Senior Managers Regime",
    url: "https://www.fca.org.uk/firms/senior-managers-and-certification-regime/senior-managers-regime",
    scope:
      "Responsibilities and reasonable steps must be examined for the applicable firm and actual approved function.",
  },
  {
    id: "responsibility",
    title: "FSMA 2000 · section 66A",
    url: "https://www.legislation.gov.uk/ukpga/2000/8/section/66A",
    scope:
      "Review all statutory conditions, including firm contravention, management responsibility and reasonable steps.",
  },
  {
    id: "s172",
    title: "Companies Act 2006 · section 172",
    url: "https://www.legislation.gov.uk/ukpga/2006/46/section/172",
    scope:
      "Duty to promote the success of the company; an adverse market outcome alone does not establish breach.",
  },
  {
    id: "s174",
    title: "Companies Act 2006 · section 174",
    url: "https://www.legislation.gov.uk/ukpga/2006/46/section/174",
    scope:
      "Reasonable care, skill and diligence require a fact-specific assessment, not an anomaly-score threshold.",
  },
  {
    id: "controls",
    title: "FCA · algorithmic trading controls review (2025)",
    url: "https://www.fca.org.uk/publications/multi-firm-reviews/algorithmic-trading-controls-high-level-observations",
    scope:
      "Review observations are not new requirements; determine relevant instrument and firm scope before applying RTS 6.",
  },
] as const;

export type Scope = "unknown" | "reported_in_scope" | "reported_out_of_scope";
export type EvidencePosition = "unknown" | "supports" | "contradicts";
export interface GovernanceRecord {
  position: EvidencePosition;
  reference: string;
  notes: string;
}
export const REVIEW_TOPICS = [
  {
    id: "primary",
    title: "Primary attribution",
    stage: "Corporate authority",
    question:
      "What do the constitution and board resolutions authorize, and who approved the deployment?",
    request: "Company constitution, signed board resolutions and deployment approvals",
    sourceIds: ["attribution"],
  },
  {
    id: "agency",
    title: "Agency & delegation",
    stage: "Corporate authority",
    question: "Who deployed the system, in what capacity, and within what delegated authority?",
    request: "Mandates, employment terms, delegation records and deployment logs",
    sourceIds: ["attribution"],
  },
  {
    id: "special",
    title: "Rule-specific attribution",
    stage: "Legal scope",
    question: "For the particular legal rule, whose act or knowledge is relevant and why?",
    request: "Identified provision, scope analysis and contemporaneous communications",
    sourceIds: ["attribution"],
  },
  {
    id: "manager",
    title: "Senior-manager responsibility",
    stage: "Management oversight",
    question:
      "Which actual function and responsibility covered this activity, and what reasonable steps were taken?",
    request:
      "Verified approval, Statement of Responsibilities, responsibility map and escalation records",
    sourceIds: ["smcr", "responsibility"],
  },
  {
    id: "controls",
    title: "Algorithmic controls",
    stage: "Management oversight",
    question: "What testing, limits, monitoring and shutdown controls applied to this deployment?",
    request: "Versioned risk limits, pre-deployment tests, kill-switch tests and incident logs",
    sourceIds: ["controls"],
  },
  {
    id: "directors",
    title: "Directors’ duties",
    stage: "Board oversight",
    question:
      "What information and decisions informed the board’s oversight, including contrary evidence?",
    request:
      "Board minutes, risk reports, decisions, director roles and the relevant factual context",
    sourceIds: ["s172", "s174"],
  },
] as const;
export type TopicId = (typeof REVIEW_TOPICS)[number]["id"];
export interface AccountabilityDetails {
  entity: string;
  jurisdiction: string;
  provision: string;
  manager: string;
  functionReference: string;
  smcrScope: Scope;
  companyScope: Scope;
  custody: string;
  reviewer: string;
  records: Record<TopicId, GovernanceRecord>;
}
export function emptyAccountability(): AccountabilityDetails {
  return {
    entity: "",
    jurisdiction: "",
    provision: "",
    manager: "",
    functionReference: "",
    smcrScope: "unknown",
    companyScope: "unknown",
    custody: "",
    reviewer: "",
    records: {
      primary: { position: "unknown", reference: "", notes: "" },
      agency: { position: "unknown", reference: "", notes: "" },
      special: { position: "unknown", reference: "", notes: "" },
      manager: { position: "unknown", reference: "", notes: "" },
      controls: { position: "unknown", reference: "", notes: "" },
      directors: { position: "unknown", reference: "", notes: "" },
    },
  };
}
export type ReviewStatus =
  "missing" | "unreferenced" | "review_required" | "scope_unresolved" | "outside_reported_scope";
export interface AccountabilityReview {
  conclusion: "not_determined";
  participantAttribution: "not_established";
  dataMode: "public_live_snapshot" | "synthetic_benchmark";
  referencedCount: number;
  totalTopics: number;
  rows: {
    id: TopicId;
    title: string;
    status: ReviewStatus;
    record: GovernanceRecord;
    question: string;
    request: string;
    sourceIds: readonly string[];
  }[];
  gaps: string[];
}
export function assessAccountability(
  scenario: Scenario,
  details: AccountabilityDetails,
): AccountabilityReview {
  const rows = REVIEW_TOPICS.map((topic) => {
    const record = { ...details.records[topic.id] };
    let status: ReviewStatus =
      record.position === "unknown"
        ? "missing"
        : record.reference.trim()
          ? "review_required"
          : "unreferenced";
    const scope =
      topic.id === "manager"
        ? details.smcrScope
        : topic.id === "directors"
          ? details.companyScope
          : null;
    if (scope === "unknown") status = "scope_unresolved";
    if (scope === "reported_out_of_scope") status = "outside_reported_scope";
    return { ...topic, status, record };
  });
  const gaps: string[] = [];
  if (!details.entity.trim()) gaps.push("Corporate entity and independent identification evidence");
  if (!details.jurisdiction.trim()) gaps.push("Jurisdiction and firm / instrument scope");
  if (!details.provision.trim()) gaps.push("Specific legal provision and its applicability");
  if (
    details.smcrScope !== "reported_out_of_scope" &&
    (!details.manager.trim() || !details.functionReference.trim())
  )
    gaps.push("Actual senior-manager function and sourced responsibility assignment");
  if (!details.custody.trim())
    gaps.push("Governance-document acquisition, authenticity and chain of custody");
  if (!details.reviewer.trim()) gaps.push("Independent legal reviewer");
  for (const row of rows) {
    if (row.status === "outside_reported_scope") continue;
    if (row.status === "scope_unresolved")
      gaps.push(`${row.title}: statutory applicability unresolved`);
    if (row.record.position === "unknown") gaps.push(`${row.title}: ${row.request}`);
    else if (!row.record.reference.trim())
      gaps.push(`${row.title}: source reference for the investigator assertion`);
    if (row.record.position !== "unknown" && !row.record.notes.trim())
      gaps.push(`${row.title}: reasoned explanation and contrary evidence`);
  }
  return {
    conclusion: "not_determined",
    participantAttribution: "not_established",
    dataMode: scenario.live ? "public_live_snapshot" : "synthetic_benchmark",
    referencedCount: rows.filter(
      (row) => row.record.position !== "unknown" && row.record.reference.trim(),
    ).length,
    totalTopics: REVIEW_TOPICS.length,
    rows,
    gaps,
  };
}

export function buildAccountabilityBrief(
  pkg: EvidencePackage,
  scenario: Scenario,
  details: AccountabilityDetails,
) {
  if (pkg.caseRef !== scenario.caseRef)
    throw new Error("Evidence package does not match the selected case");
  const review = assessAccountability(scenario, details);
  return {
    schema: "probata.accountability-review/1",
    status: "UNSIGNED_REVIEW_DRAFT",
    caseRef: pkg.caseRef,
    generatedAt: pkg.generatedAt,
    evidencePackageHash: pkg.auditTrail.packageHash,
    datasetHash: pkg.auditTrail.datasetHash,
    caseObservation: {
      pattern: pkg.executiveSummary.pattern,
      venue: pkg.executiveSummary.venue,
      metrics: pkg.technicalAppendix.metrics,
    },
    investigatorSupplied: structuredClone(details),
    review,
    sources: ACCOUNTABILITY_SOURCES,
    limitations: [
      "No finding of liability, intent, statutory breach, causation or director disqualification. This is not an FCA notice or legal advice.",
      "Named entities, people, functions and document references are supplied by the investigator and are not independently verified.",
      scenario.live
        ? "Public exchange trades are anonymous. Market tape cannot establish participant identity or corporate responsibility."
        : "This case uses synthetic benchmark records. It is not a real allegation against any named person or company.",
      "Evidence coverage measures referenced topics only, not confidence in guilt or compliance. Contrary evidence is preserved.",
      "Corporate attribution is distinct from piercing the corporate veil. Applicability and the purpose of each rule require independent legal analysis.",
      "A draft hash detects later changes; it does not authenticate referenced documents, certify custody or establish admissibility.",
    ],
  };
}
export type AccountabilityBrief = ReturnType<typeof buildAccountabilityBrief>;
export function accountabilityMarkdown(brief: AccountabilityBrief): string {
  const d = brief.investigatorSupplied;
  return [
    `# Corporate accountability review · ${brief.caseRef}`,
    `Status: ${brief.status}`,
    `Generated: ${brief.generatedAt}`,
    `Evidence package SHA-256: ${brief.evidencePackageHash}`,
    `Dataset SHA-256: ${brief.datasetHash}`,
    `\n## Investigator-supplied context (unverified)`,
    `Entity: ${d.entity || "Not supplied"}`,
    `Jurisdiction: ${d.jurisdiction || "Not supplied"}`,
    `Provision: ${d.provision || "Not supplied"}`,
    `Manager: ${d.manager || "Not supplied"}`,
    `Function / responsibility source: ${d.functionReference || "Not supplied"}`,
    `SM&CR scope: ${d.smcrScope}`,
    `Companies Act scope: ${d.companyScope}`,
    `Custody: ${d.custody || "Not supplied"}`,
    `Reviewer: ${d.reviewer || "Not supplied"}`,
    "\n## Market observations (not corporate attribution)",
    `Data mode: ${brief.review.dataMode}`,
    `Pattern lead: ${brief.caseObservation.pattern}`,
    `Venue: ${brief.caseObservation.venue}`,
    ...brief.caseObservation.metrics.map((m) => `- ${m.label}: ${m.value}`),
    "\n## Review questions",
    ...brief.review.rows.map(
      (row) =>
        `\n### ${row.title}\nStatus: ${row.status}\nInvestigator position: ${row.record.position}\nSource: ${row.record.reference || "Not supplied"}\nNotes / contrary evidence: ${row.record.notes || "Not supplied"}\nQuestion: ${row.question}\nEvidence request: ${row.request}\nLegal sources: ${row.sourceIds.join(", ")}`,
    ),
    `\n## Outstanding evidence\n${brief.review.gaps.length ? brief.review.gaps.map((gap) => `- ${gap}`).join("\n") : "All requested fields supplied; authenticity, legal sufficiency and independent review remain unresolved."}`,
    "\n## Limits",
    ...brief.limitations.map((limit) => `- ${limit}`),
    "\n## Legal sources",
    ...brief.sources.map(
      (source) => `- ${source.id}: ${source.title}\n  ${source.url}\n  ${source.scope}`,
    ),
  ].join("\n");
}
