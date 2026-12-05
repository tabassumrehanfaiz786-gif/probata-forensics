import { describe, expect, it } from "vitest";
import {
  assessAccountability,
  buildAccountabilityBrief,
  emptyAccountability,
  REVIEW_TOPICS,
} from "@/lib/forge/attribution";
import { getScenarios } from "@/lib/forge/scenarios";
import { runDetector } from "@/lib/forge/detection";
import { buildEvidencePackage, sha256 } from "@/lib/forge/evidence";
import { DEFAULT_SETTINGS } from "@/lib/forge/types";

function fixture() {
  const s = getScenarios()[0];
  if (!s) throw new Error("Missing scenario");
  return s;
}
describe("corporate accountability review safeguards", () => {
  it("leaves all six governance topics unresolved with no evidence", () => {
    const r = assessAccountability(fixture(), emptyAccountability());
    expect(r.referencedCount).toBe(0);
    expect(r.totalTopics).toBe(6);
    expect(r.rows.filter((row) => row.status === "missing")).toHaveLength(4);
    expect(r.rows.filter((row) => row.status === "scope_unresolved")).toHaveLength(2);
  });
  it("does not count unsupported assertions as referenced evidence", () => {
    const d = emptyAccountability();
    d.records.primary = {
      position: "supports",
      reference: " ",
      notes: "Board authorized deployment",
    };
    const r = assessAccountability(fixture(), d);
    expect(r.rows.find((row) => row.id === "primary")?.status).toBe("unreferenced");
    expect(r.referencedCount).toBe(0);
  });
  it("never determines liability even with six sourced assertions", () => {
    const d = emptyAccountability();
    d.smcrScope = "reported_in_scope";
    d.companyScope = "reported_in_scope";
    for (const topic of REVIEW_TOPICS)
      d.records[topic.id] = {
        position: "supports",
        reference: `document-${topic.id}`,
        notes: "Investigator analysis",
      };
    const r = assessAccountability(fixture(), d);
    expect(r.referencedCount).toBe(6);
    expect(r.conclusion).toBe("not_determined");
    expect(r.rows.every((row) => row.status === "review_required")).toBe(true);
  });
  it("preserves contrary governance evidence without determining breach", () => {
    const d = emptyAccountability();
    d.records.controls = {
      position: "contradicts",
      reference: "passing-kill-switch-test",
      notes: "Control worked during the incident",
    };
    const row = assessAccountability(fixture(), d).rows.find((row) => row.id === "controls");
    expect(row?.record.position).toBe("contradicts");
    expect(row?.record.reference).toBe("passing-kill-switch-test");
    expect(row?.status).toBe("review_required");
  });
  it("does not assess manager or director rules outside their reported scope", () => {
    const d = emptyAccountability();
    d.smcrScope = "reported_out_of_scope";
    d.companyScope = "reported_out_of_scope";
    const r = assessAccountability(fixture(), d);
    expect(r.rows.find((row) => row.id === "manager")?.status).toBe("outside_reported_scope");
    expect(r.rows.find((row) => row.id === "directors")?.status).toBe("outside_reported_scope");
  });
  it("cannot infer corporate identity from a real public tape snapshot", () => {
    const s = { ...fixture(), live: { promotedAt: 1, alerts: ["wash"], tickCount: 50 } };
    const d = emptyAccountability();
    d.entity = "Investigator-named firm";
    const r = assessAccountability(s, d);
    expect(r.dataMode).toBe("public_live_snapshot");
    expect(r.participantAttribution).toBe("not_established");
    expect(r.conclusion).toBe("not_determined");
  });
  it("anchors the draft to its case package and makes investigator data immutable in the exported snapshot", async () => {
    const s = fixture();
    const d = emptyAccountability();
    d.entity = "Research fixture";
    const pkg = await buildEvidencePackage(runDetector(s, DEFAULT_SETTINGS), s, {
      role: "analyst",
      status: "new",
      generatedAt: new Date("2026-12-05T20:18:00Z"),
      threshold: 60,
      cap: 95,
      narratives: {},
      audit: [],
    });
    const brief = buildAccountabilityBrief(pkg, s, d);
    d.entity = "Changed";
    expect(brief.investigatorSupplied.entity).toBe("Research fixture");
    expect(brief.evidencePackageHash).toBe(pkg.auditTrail.packageHash);
    expect(brief.status).toBe("UNSIGNED_REVIEW_DRAFT");
    expect(brief.review.dataMode).toBe("synthetic_benchmark");
    expect(await sha256(JSON.stringify(brief))).not.toBe(
      await sha256(JSON.stringify({ ...brief, status: "altered" })),
    );
    expect(() => buildAccountabilityBrief({ ...pkg, caseRef: "other-case" }, s, d)).toThrow();
  });
});
