import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Building2,
  Download,
  ExternalLink,
  FileCheck2,
  FileSearch,
  Fingerprint,
  Landmark,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useForge } from "@/lib/forge/store";
import { downloadText, sha256 } from "@/lib/forge/evidence";
import {
  ACCOUNTABILITY_SOURCES,
  accountabilityMarkdown,
  assessAccountability,
  buildAccountabilityBrief,
  emptyAccountability,
  REVIEW_TOPICS,
  type AccountabilityBrief,
  type AccountabilityDetails,
  type EvidencePosition,
  type GovernanceRecord,
  type ReviewStatus,
  type Scope,
  type TopicId,
} from "@/lib/forge/attribution";

export const Route = createFileRoute("/attribution")({
  validateSearch: (s: Record<string, unknown>): { caseId?: string } =>
    typeof s["caseId"] === "string" ? { caseId: s["caseId"] } : {},
  head: () => ({
    meta: [
      { title: "Corporate accountability · Probata Forensics" },
      {
        name: "description",
        content:
          "Case-linked corporate attribution research, governance evidence and source-linked senior-manager and director-duty review briefs.",
      },
      { property: "og:title", content: "Corporate accountability · Probata Forensics" },
      {
        property: "og:description",
        content:
          "Review corporate authority, governance evidence and statutory applicability without automated findings of liability.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Accountability,
});

const STATUS: Record<ReviewStatus, string> = {
  missing: "Evidence missing",
  unreferenced: "Assertion without source",
  review_required: "Independent review needed",
  scope_unresolved: "Applicability unresolved",
  outside_reported_scope: "Outside reported scope",
};
const SCOPE: Record<Scope, string> = {
  unknown: "Applicability unknown",
  reported_in_scope: "Reported in scope · unverified",
  reported_out_of_scope: "Reported outside scope · unverified",
};
const POSITION: Record<EvidencePosition, string> = {
  unknown: "Unknown / not supplied",
  supports: "Supports the review proposition",
  contradicts: "Contrary / qualifying evidence",
};

function Accountability() {
  const { detections, ready } = useForge();
  const { caseId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const selected = caseId ?? detections[0]?.caseRef;
  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-5 border-b border-border pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium text-primary">
            <Building2 className="h-4 w-4" />
            Governance research
          </div>
          <h1 className="mt-2 text-2xl font-semibold">Corporate accountability</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Market observations are not corporate fault. Identity, authority, statutory scope and
            reasonable steps need independent evidence.
          </p>
        </div>
        <label className="grid w-full min-w-0 gap-2 text-xs sm:w-80">
          Evidence case
          <Select
            value={selected ?? ""}
            onValueChange={(value) => void navigate({ search: { caseId: value } })}
          >
            <SelectTrigger aria-label="Accountability evidence case">
              <SelectValue placeholder="Select case" />
            </SelectTrigger>
            <SelectContent>
              {detections.map((d) => (
                <SelectItem key={d.caseRef} value={d.caseRef}>
                  {d.caseRef} · {d.pair}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </header>
      {selected && detections.some((d) => d.caseRef === selected) ? (
        <AccountabilityCase key={selected} caseId={selected} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {ready ? "Case unavailable. Select an existing case." : "Loading evidence cases…"}
        </p>
      )}
    </div>
  );
}

function AccountabilityCase({ caseId }: { caseId: string }) {
  const { scenarioOf, detections, buildPackage } = useForge();
  const scenario = scenarioOf(caseId);
  const detection = detections.find((d) => d.caseRef === caseId);
  const [details, setDetails] = useState<AccountabilityDetails>(emptyAccountability);
  const [brief, setBrief] = useState<AccountabilityBrief | null>(null);
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("evidence");
  const revision = useRef(0);
  if (!scenario || !detection) return <p className="text-muted-foreground">Case unavailable.</p>;
  const assessment = assessAccountability(scenario, details);
  const invalidate = () => {
    revision.current += 1;
    setBrief(null);
    setHash("");
  };
  const edit = (
    key: Exclude<keyof AccountabilityDetails, "records" | "smcrScope" | "companyScope">,
    value: string,
  ) => {
    setDetails((d) => ({ ...d, [key]: value }));
    invalidate();
  };
  const editScope = (key: "smcrScope" | "companyScope", value: string) => {
    if (value !== "unknown" && value !== "reported_in_scope" && value !== "reported_out_of_scope")
      return;
    setDetails((d) => ({ ...d, [key]: value }));
    invalidate();
  };
  const editRecord = (id: TopicId, patch: Partial<GovernanceRecord>) => {
    setDetails((d) => ({ ...d, records: { ...d.records, [id]: { ...d.records[id], ...patch } } }));
    invalidate();
  };
  const scopeField = (key: "smcrScope" | "companyScope", label: string) => (
    <label className="grid min-w-0 gap-2 text-sm">
      {label}
      <Select value={details[key]} onValueChange={(value) => editScope(key, value)}>
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(SCOPE) as Scope[]).map((scope) => (
            <SelectItem key={scope} value={scope}>
              {SCOPE[scope]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
  const generate = async () => {
    const version = revision.current;
    setBusy(true);
    try {
      const pkg = await buildPackage(caseId);
      if (!pkg) throw new Error("Evidence case unavailable");
      const next = buildAccountabilityBrief(pkg, scenario, details);
      const digest = await sha256(JSON.stringify(next));
      if (version !== revision.current) {
        toast.info("Evidence changed. Prepare a fresh brief.");
        return;
      }
      setBrief(next);
      setHash(digest);
      setTab("brief");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not prepare review brief");
    } finally {
      setBusy(false);
    }
  };
  const exportBrief = (format: "json" | "md") => {
    if (!brief || !hash) return;
    const text =
      format === "json"
        ? JSON.stringify(
            {
              brief,
              briefHash: hash,
              hashAlgorithm: "SHA-256",
              hashScope: "JSON.stringify(brief)",
            },
            null,
            2,
          )
        : `${accountabilityMarkdown(brief)}\n\nBrief SHA-256 (JSON payload): ${hash}\n`;
    downloadText(
      `${caseId}-accountability-DRAFT.${format}`,
      text,
      format === "json" ? "application/json" : "text/markdown",
    );
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <Link
          to="/cases/$caseId"
          params={{ caseId }}
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          {caseId}
          <ExternalLink className="h-3 w-3" />
        </Link>
        <span className={scenario.live ? "text-success" : "text-alert"}>
          {scenario.live
            ? "Public live snapshot · anonymous participants"
            : "Synthetic benchmark · no real allegation"}
        </span>
      </div>
      <section
        aria-label="Accountability evidence chain"
        className="grid gap-3 border-y border-border py-5 sm:grid-cols-4"
      >
        {[
          {
            icon: FileSearch,
            title: "Market observation",
            detail: `${scenario.trades.length} trade records`,
          },
          {
            icon: Fingerprint,
            title: "Identity & authority",
            detail: "Independent documents required",
          },
          {
            icon: ShieldCheck,
            title: "Management oversight",
            detail: "Scope and reasonable steps",
          },
          {
            icon: Landmark,
            title: "Board accountability",
            detail: "Legal review · no determination",
          },
        ].map((stage, index) => (
          <div key={stage.title} className="relative flex min-w-0 items-start gap-3 sm:block">
            <stage.icon
              className={
                index === 0
                  ? "h-5 w-5 shrink-0 text-primary"
                  : "h-5 w-5 shrink-0 text-muted-foreground"
              }
            />
            <div>
              <h2 className="mt-0 text-sm font-medium sm:mt-3">{stage.title}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{stage.detail}</p>
            </div>
            {index < 3 && (
              <>
                <ArrowRight
                  aria-hidden="true"
                  className="absolute right-1 top-0 hidden h-4 w-4 text-muted-foreground sm:block"
                />
                <ArrowDown
                  aria-hidden="true"
                  className="ml-auto h-4 w-4 shrink-0 text-muted-foreground sm:hidden"
                />
              </>
            )}
          </div>
        ))}
      </section>
      <div className="grid grid-cols-1 gap-4 border-b border-border pb-5 sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Governance topics with references</p>
          <p className="mt-1 font-mono text-2xl text-primary">
            {assessment.referencedCount}
            <span className="text-sm text-muted-foreground"> / {assessment.totalTopics}</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Evidence & scope gaps</p>
          <p className="mt-1 font-mono text-2xl text-alert">{assessment.gaps.length}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Legal responsibility</p>
          <p className="mt-2 text-base font-medium">Not determined</p>
        </div>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="evidence">Governance evidence</TabsTrigger>
          <TabsTrigger value="assessment">Attribution review</TabsTrigger>
          <TabsTrigger value="brief">Review brief</TabsTrigger>
        </TabsList>
        <TabsContent value="evidence" className="mt-5 space-y-6">
          <section className="space-y-4 border-b border-border pb-6">
            <h2 className="text-base font-semibold">Entity, responsibility & legal scope</h2>
            <p className="text-xs text-muted-foreground">
              Investigator-supplied context · unverified · kept for this page session; export to
              retain.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm">
                Corporate entity
                <Input value={details.entity} onChange={(e) => edit("entity", e.target.value)} />
              </label>
              <label className="grid gap-2 text-sm">
                Jurisdiction and firm / instrument scope
                <Input
                  value={details.jurisdiction}
                  onChange={(e) => edit("jurisdiction", e.target.value)}
                />
              </label>
              <label className="grid gap-2 text-sm md:col-span-2">
                Specific legal provision and applicability basis
                <Textarea
                  rows={2}
                  value={details.provision}
                  onChange={(e) => edit("provision", e.target.value)}
                />
              </label>
              {scopeField("smcrScope", "SM&CR applicability")}
              {scopeField("companyScope", "Companies Act applicability")}
              <label className="grid gap-2 text-sm">
                Senior manager (investigator-identified)
                <Input value={details.manager} onChange={(e) => edit("manager", e.target.value)} />
              </label>
              <label className="grid gap-2 text-sm">
                Actual function and responsibility source
                <Input
                  value={details.functionReference}
                  onChange={(e) => edit("functionReference", e.target.value)}
                />
              </label>
              <label className="grid gap-2 text-sm">
                Document acquisition & custody
                <Textarea
                  rows={3}
                  value={details.custody}
                  onChange={(e) => edit("custody", e.target.value)}
                />
              </label>
              <label className="grid gap-2 text-sm">
                Independent reviewer
                <Input
                  value={details.reviewer}
                  onChange={(e) => edit("reviewer", e.target.value)}
                />
              </label>
            </div>
            <p className="text-xs text-alert">
              A trading job title is not an approved Senior Management Function. Actual
              responsibilities and applicable rules must be sourced.
            </p>
          </section>
          <div className="grid gap-x-6 gap-y-5 lg:grid-cols-2">
            {REVIEW_TOPICS.map((topic) => (
              <section key={topic.id} className="min-w-0 space-y-3 border-b border-border pb-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{topic.title}</h3>
                  <span className="text-xs text-muted-foreground">{topic.stage}</span>
                </div>
                <p className="min-h-10 text-sm text-muted-foreground">{topic.question}</p>
                <label className="grid gap-2 text-xs">
                  Investigator position
                  <Select
                    value={details.records[topic.id].position}
                    onValueChange={(value) => {
                      if (value === "unknown" || value === "supports" || value === "contradicts")
                        editRecord(topic.id, { position: value });
                    }}
                  >
                    <SelectTrigger aria-label={`${topic.title} position`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(POSITION) as EvidencePosition[]).map((value) => (
                        <SelectItem key={value} value={value}>
                          {POSITION[value]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-2 text-xs">
                  Document / evidence reference
                  <Input
                    aria-label={`${topic.title} source`}
                    value={details.records[topic.id].reference}
                    onChange={(e) => editRecord(topic.id, { reference: e.target.value })}
                  />
                </label>
                <label className="grid gap-2 text-xs">
                  Reasoning and contrary evidence
                  <Textarea
                    aria-label={`${topic.title} reasoning`}
                    rows={3}
                    value={details.records[topic.id].notes}
                    onChange={(e) => editRecord(topic.id, { notes: e.target.value })}
                  />
                </label>
              </section>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="assessment" className="mt-5 space-y-6">
          <section className="space-y-3">
            <h2 className="text-base font-semibold">Attribution & accountability questions</h2>
            <p className="text-sm text-muted-foreground">
              Referenced documents remain unverified. Supporting or contrary assertions never
              establish liability or compliance.
            </p>
            {assessment.rows.map((row) => (
              <article key={row.id} className="space-y-2 border-b border-border py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{row.title}</h3>
                  <span
                    className={
                      row.status === "review_required"
                        ? "text-xs text-primary"
                        : "text-xs text-alert"
                    }
                  >
                    {STATUS[row.status]}
                  </span>
                </div>
                <p className="text-sm">{row.question}</p>
                <p className="break-words text-xs text-muted-foreground">
                  {POSITION[row.record.position]} · Source: {row.record.reference || "Not supplied"}
                </p>
                {row.record.notes && (
                  <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                    {row.record.notes}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">Requested: {row.request}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {ACCOUNTABILITY_SOURCES.filter((s) =>
                    row.sourceIds.some((id) => id === s.id),
                  ).map((s) => (
                    <a
                      key={s.id}
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-primary underline"
                    >
                      {s.title}
                    </a>
                  ))}
                </div>
              </article>
            ))}
          </section>
          <section>
            <h2 className="text-sm font-semibold">Outstanding evidence & scope</h2>
            {assessment.gaps.length ? (
              <ul className="mt-3 space-y-2">
                {assessment.gaps.map((gap) => (
                  <li key={gap} className="text-sm text-muted-foreground">
                    • {gap}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-alert">
                All requested fields supplied; authenticity and legal sufficiency still require
                independent review.
              </p>
            )}
          </section>
        </TabsContent>
        <TabsContent value="brief" className="mt-5 space-y-5">
          {brief ? (
            <section aria-label="Corporate accountability review brief" className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-alert">
                <FileCheck2 className="h-4 w-4" />
                Unsigned review draft · no enforcement authority
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => exportBrief("md")}>
                  <Download className="h-4 w-4" />
                  Markdown
                </Button>
                <Button variant="outline" onClick={() => exportBrief("json")}>
                  <Download className="h-4 w-4" />
                  JSON
                </Button>
              </div>
              <p className="break-all font-mono text-xs text-muted-foreground">
                Brief SHA-256: {hash}
              </p>
              <pre className="whitespace-pre-wrap break-words border-t border-border pt-5 font-serif text-sm leading-7">
                {accountabilityMarkdown(brief)}
              </pre>
            </section>
          ) : (
            <div className="border-y border-border py-8">
              <FileSearch className="mb-3 h-6 w-6 text-muted-foreground" />
              <h2 className="text-base font-medium">No current review brief</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Independent review pending. Missing evidence will remain explicit in the draft.
              </p>
            </div>
          )}
        </TabsContent>
      </Tabs>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <p className="max-w-2xl text-xs text-muted-foreground">
          Unsigned research brief, not an FCA notice. References do not authenticate documents, and
          hashes do not certify admissibility.
        </p>
        <Button onClick={() => void generate()} disabled={busy}>
          <FileCheck2 className="h-4 w-4" />
          {busy ? "Preparing…" : "Prepare review brief"}
        </Button>
      </footer>
      <section className="space-y-3 border-t border-border pt-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Scale className="h-4 w-4 text-primary" />
          Legal sources & scope notes
        </h2>
        {ACCOUNTABILITY_SOURCES.map((s) => (
          <div key={s.id} className="space-y-1">
            <a
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-primary underline"
            >
              {s.title}
            </a>
            <p className="text-xs text-muted-foreground">{s.scope}</p>
          </div>
        ))}
      </section>
    </>
  );
}
