import { writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { rows, sql } from "@/db/client";
import { ROLES, can } from "@/lib/access";
import type { ReportView } from "@/lib/contracts";
import { AS_OF, daysBetween } from "@/lib/dates";
import { getActions } from "@/server/modules/actions";
import { getAgeing } from "@/server/modules/ageing";
import { getJourney } from "@/server/modules/journey";
import { getReport } from "@/server/modules/report";
import { drawReport, fit, safeText, wrap } from "@/server/modules/report/pdf";
import { SESSION_COOKIE, signSession } from "@/server/auth/session";
import { freshDb } from "./setup-db";

process.env.SESSION_SECRET = "unit-test-secret-not-used-anywhere-else";
const pages = async (b: Uint8Array) => { expect(Buffer.from(b.slice(0, 4)).toString()).toBe("%PDF"); return (await PDFDocument.load(b)).getPageCount(); };
const figure = (r: ReportView, id: string) => r.figures.find((f) => f.id === id);

describe("weekly report", () => {
  beforeAll(async () => { await freshDb(); });

  it("covers the seven days that end on the as-of date", async () => {
    const r = await getReport("executive");
    expect([r.from, r.to, r.range, r.fileName]).toEqual(["2026-12-10", AS_OF, "10 Dec to 16 Dec 2026", "leaf-to-line-weekly-2026-12-16.pdf"]);
    expect(daysBetween(r.from, r.to)).toBe(6);
  });
  it("shows the same figures as the views they come from", async () => {
    const [r, ageing, board, journey] = await Promise.all([getReport("executive"), getAgeing(), getActions("executive"), getJourney()]);
    const [b] = await rows<{ kg: number; n: number; wet: number }>(sql`select sum(weight_kg)::float8 as kg, count(*)::int as n, (count(*) filter (where moisture_pct > 15))::int as wet from bale_cards where bought_on between ${r.from} and ${r.to}`);
    expect(figure(r, "bought")!.value).toBeCloseTo(b!.kg, 6);
    expect(figure(r, "bought")!.detail).toBe(`In ${b!.n} deliveries`);
    expect(figure(r, "wet")!.value).toBe(b!.wet);
    expect(figure(r, "store")!.value).toBe(ageing.totalKg);
    expect(figure(r, "risk")!.value).toBe(ageing.atRiskKg);
    expect(r.actions.map((a) => [a.id, a.valueUsd, a.due])).toEqual(board.actions.slice(0, 5).map((a) => [a.id, a.valueUsd, a.due]));
    expect(r.loss!.stages.map((s) => [s.name, s.lossPct])).toEqual(journey!.stages.map((s) => [s.name, s.lossPct]));
    const soonest = ageing.lots.filter((l) => l.kind === "processed").map((l) => l.windowCloses!).sort()[0];
    expect(r.nextLot).toContain(ageing.lots.find((l) => l.windowCloses === soonest)!.id);
  });
  it("lists the two wet deliveries from Cluster 3 and says so first", async () => {
    const r = await getReport("leaf");
    expect(r.week!.deliveries.map((d) => [d.day, d.wet, d.moisturePct])).toEqual([["2026-12-14", true, 15.8], ["2026-12-15", true, 16.2]]);
    expect(r.week!.deliveries.every((d) => d.cluster.includes("Cluster 3"))).toBe(true);
    expect(r.headline).toMatch(/^2 deliveries came in this week, 3,060 kg in all, and both arrived wet\./);
  });
  it("never gives stock or risk a change, as no history is kept for them", async () => {
    const r = await getReport("executive");
    expect([figure(r, "store")!.change, figure(r, "risk")!.change]).toEqual([null, null]);
    expect(figure(r, "bought")!.change).toBe("None the week before");
  });
  it("leaves out what a role cannot see", async () => {
    for (const role of ROLES) {
      const r = await getReport(role);
      expect(figure(r, "bought") !== undefined).toBe(can(role, "demand") || can(role, "genealogy"));
      expect(figure(r, "wet") !== undefined).toBe(can(role, "genealogy"));
      expect((r.week?.deliveries.length ?? 0) > 0).toBe(can(role, "genealogy"));
      for (const id of ["store", "risk"]) expect(figure(r, id) !== undefined).toBe(can(role, "ageing"));
      expect(r.nextLot !== null).toBe(can(role, "ageing"));
      expect(r.loss !== null).toBe(can(role, "journey"));
      const allowed = new Set((await getActions(role)).actions.map((a) => a.id));
      expect(r.actions.every((a) => allowed.has(a.id))).toBe(true);
      expect(r.headline.length).toBeGreaterThan(20);
    }
    expect(JSON.stringify(await getReport("planner"))).not.toMatch(/Juraci|Lair|arrived wet/);
  });
  it("draws one A4 page for every role", async () => {
    for (const role of ROLES) {
      const b = await drawReport(await getReport(role));
      if (process.env.REPORT_PDF_DIR) writeFileSync(`${process.env.REPORT_PDF_DIR}/rp-${role}.pdf`, b);
      expect(await pages(b)).toBe(1);
      const { width, height } = (await PDFDocument.load(b)).getPage(0).getSize();
      expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);
    }
  });
  it("stays on one page with far too much text, odd letters and no data at all", async () => {
    const r = await getReport("executive"), long = "Venâncio Aires, Candelária, Иван, ağaç 葉 ".repeat(30);
    const full: ReportView = { ...r, headline: long, nextLot: long, roleLabel: long, figures: r.figures.map((f) => ({ ...f, display: "123,456,789 kg", detail: long, change: long })), actions: Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, title: long, step: long, valueUsd: 123_456_789, due: AS_OF })),
      week: { deliveries: Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, day: AS_OF, farmer: long, cluster: long, kg: 123_456, moisturePct: 16, wet: true })), note: long }, loss: { stages: r.loss!.stages, note: long }, sources: [...r.sources, { system: "SAP", detail: long }] };
    const b = await drawReport(full);
    if (process.env.REPORT_PDF_DIR) writeFileSync(`${process.env.REPORT_PDF_DIR}/rp-full.pdf`, b);
    expect(await pages(b)).toBe(1);
    expect(await pages(await drawReport({ ...r, headline: "", figures: [], actions: [], week: null, nextLot: null, loss: null, sources: [] }))).toBe(1);
  });
  it("keeps Brazilian names, replaces letters the font lacks, and fits every line", async () => {
    expect(safeText("Venâncio Aires, Candelária, João Gonçalves")).toBe("Venâncio Aires, Candelária, João Gonçalves");
    expect(safeText("−3 %\n‑ ağaç 葉")).toBe("-3 % - agaç ?");
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    for (const s of [...wrap("word ".repeat(80), font, 9, 120, 3), ...wrap("x".repeat(400), font, 9, 120, 3), fit("y".repeat(90), font, 9, 120)]) expect(font.widthOfTextAtSize(s, 9)).toBeLessThanOrEqual(120);
    expect(wrap("word ".repeat(80), font, 9, 120, 3)).toHaveLength(3);
  });
  it("serves the file from the PDF route", async () => {
    const { GET } = await import("@/app/api/report/pdf/route");
    const res = await GET(new Request("http://localhost/api/report/pdf", { headers: { cookie: `${SESSION_COOKIE}=${await signSession("planner")}` } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toContain("leaf-to-line-weekly-2026-12-16.pdf");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await pages(new Uint8Array(await res.arrayBuffer()))).toBe(1);
  });
});

/** The app as it ships for now. Modules are loaded fresh, because the switch is read once. */
describe("with factory and markets switched off", () => {
  beforeAll(async () => { vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_DISABLED_STOPS", undefined); await (await import("./setup-db")).freshDb(); });
  afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("says nothing about either, for any role, and still draws one page", async () => {
    const { getReport: get } = await import("@/server/modules/report"), { drawReport: draw } = await import("@/server/modules/report/pdf");
    for (const role of ROLES) {
      const r = await get(role), said = { ...r, role: "", roleLabel: "" };
      expect(JSON.stringify(said)).not.toMatch(/factory|\bline \d|blending|manufactur|packag|foil|shipment|shipped|MES|BOM/i);
      const b = await draw(r);
      if (process.env.REPORT_PDF_DIR) writeFileSync(`${process.env.REPORT_PDF_DIR}/rp-off-${role}.pdf`, b);
      expect(await pages(b)).toBe(1);
    }
    expect((await get("executive")).loss!.stages.map((s) => s.name)).toEqual(["Buying", "Threshing", "Storage"]);
  });
});
