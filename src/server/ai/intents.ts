import "server-only";
import type { Permission, Role } from "@/lib/access";
import type { AssistantAnswer, Source } from "@/lib/contracts";
import { day, dayYear, dec1, dec2, int, mt, msticks, pct, usd } from "@/lib/format";
import { traceFrom } from "@/lib/trace";
import { getAgeing } from "@/server/modules/ageing";
import { getDemand } from "@/server/modules/demand";
import { getExecution } from "@/server/modules/execution";
import { getFactory, getRca } from "@/server/modules/factory";
import { getGenealogy } from "@/server/modules/genealogy";
import { getJourney } from "@/server/modules/journey";
import { getMaterials } from "@/server/modules/materials";
import { getNetwork } from "@/server/modules/network";
import { getOverview } from "@/server/modules/overview";
import { getSyncView } from "@/server/modules/sync";
import { placeHref } from "@/lib/places";

type Cell = string | number | null;
export interface IntentResult { text: string; table: AssistantAnswer["table"]; sources: Source[]; href: string }
export interface Intent { id: string; about: string; permission: Permission; /** Each pattern that matches adds its weight. */ match: [RegExp, number][]; run: (q: string, role: Role) => Promise<IntentResult> }

const DAYS = 30;
const MAX_LISTED = 50;
const table = (columns: string[], rows: Cell[][]) => ({ columns, rows });
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const plural = (n: number, word: string) => `${int(n)} ${word}${n === 1 ? "" : "s"}`;
const lotIn = (q: string) => { const m = /\blot[\s-]*0*(\d{1,3})\b/i.exec(q); return m ? `LOT-${m[1]!.padStart(2, "0")}` : null; };
const lineIn = (q: string) => /\bline\s*(\d)\b/i.exec(q)?.[1] ?? null;
const blendIn = (q: string) => /\bblend\s*([a-z])\b/i.exec(q)?.[1]?.toUpperCase() ?? null;

export const INTENTS: Intent[] = [
  { id: "demand", about: "leaf needed against leaf available", permission: "demand",
    match: [[/\b(need|needs|needed|demand|require|enough|shortfall)\b/i, 2], [/\bleaf\b/i, 1], [/\bblend\b/i, 1], [/next quarter|\bq1\b/i, 2], [/\b(available|cover|stock)\b/i, 1]],
    run: async (q) => {
      const d = await getDemand(), x = blendIn(q);
      const blends = d.blends.filter((b) => !x || b.blend.name.toUpperCase().endsWith(` ${x}`));
      const shown = blends.length ? blends : d.blends;
      const text = shown.map((b) => `${b.blend.name} needs ${mt(b.leafNeededKg)} of leaf in ${d.quarter.label}, and ${mt(b.availableKg)} is available${b.offGradeKg > 0 ? `, including ${mt(b.offGradeKg)} off-grade` : ""}.`).join(" ");
      const one = shown.length === 1 ? shown[0]! : null;
      return { text, sources: d.sources, href: "/?at=warehouse&view=cover", table: one
        ? table(["Grade", "Share", "Needed", "Available", "Gap"], one.byGrade.map((g) => [`${g.gradeId}, ${g.gradeName}`, pct(g.sharePct, 0), mt(g.needKg), mt(g.availableKg), mt(g.gapKg)]))
        : table(["Blend", "Needed", "Available", "Off-grade"], shown.map((b) => [b.blend.name, mt(b.leafNeededKg), mt(b.availableKg), mt(b.offGradeKg)])) };
    } },
  { id: "safety", about: "safety stock by grade", permission: "demand",
    match: [[/safety[\s-]*stock/i, 5], [/\bbreach/i, 4], [/\bamax\b/i, 3], [/\bgrades?\b/i, 1], [/\btargets?\b/i, 1]],
    run: async () => {
      const d = await getDemand(), low = d.grades.filter((g) => g.breach.length);
      const text = low.length ? `${plural(low.length, "grade")} ${low.length === 1 ? "is" : "are"} below a safety stock target. ${low.map((g) => `${g.gradeId} has ${mt(g.availableKg)} in stock, below its ${list(g.breach)} target${g.breach.length > 1 ? "s" : ""}.`).join(" ")}` : "Every grade is at or above its safety stock target.";
      return { text, sources: d.sources, href: "/?at=warehouse&view=cover", table: table(["Grade", "In stock", "Kinaxis target", "AMAX target", "Status"], d.grades.map((g) => [`${g.gradeId}, ${g.gradeName}`, mt(g.availableKg), mt(g.kinaxisTargetKg), mt(g.amaxTargetKg), g.statusLabel])) };
    } },
  { id: "ageing", about: "lots near the end of their ageing window", permission: "ageing",
    match: [[/\bage?ing\b|\baged?\b|\boldest\b/i, 4], [/\bwindow\b/i, 3], [/use (it |them )?first|used first|expir/i, 4], [/\bat risk\b/i, 2], [/\b(leaf|lots?)\b/i, 1]],
    run: async () => {
      const a = await getAgeing(), red = a.lots.filter((l) => l.status === "bad");
      const listed = a.lots.filter((l) => l.status === "bad" || l.status === "warn").sort((x, y) => (y.score ?? 0) - (x.score ?? 0));
      const text = red.length
        ? `${mt(a.atRiskKg)} is at ageing risk, worth ${usd(a.atRiskUsd)}. ${red.map((l) => `${l.id} closes its window${l.windowCloses ? ` on ${dayYear(l.windowCloses)}` : ""}: ${l.actionLabel.toLowerCase()}. ${l.reason}`).join(" ")}`
        : "No lot is at high ageing risk.";
      return { text, sources: a.sources, href: "/?at=warehouse&view=ageing", table: table(["Lot", "Grade", "Stock", "Window closes", "Risk score", "Action"], listed.map((l) => [l.id, l.gradeId, mt(l.currentKg), l.windowCloses ? dayYear(l.windowCloses) : null, l.score === null ? null : Math.round(l.score), l.actionLabel])) };
    } },
  { id: "surplus", about: "surplus and off-grade leaf to sell or move", permission: "ageing",
    match: [[/off[\s-]?grade/i, 4], [/\bsurplus\b|\boversupply\b/i, 4], [/\b(sell|sale|sold|buyer)\b/i, 4], [/\b(transfer|other blend)\b/i, 3]],
    run: async () => {
      const a = await getAgeing(), sell = a.lots.filter((l) => l.action === "sell"), move = a.lots.filter((l) => l.action === "other_blend" || l.action === "transfer");
      const text = `${sell.length ? sell.map((l) => `${l.id} (${mt(l.currentKg)}, ${l.gradeName.toLowerCase()}) is recommended for sale${l.market ? ` to ${l.market.name}, worth about ${usd(l.market.valueUsd)}` : ""}. ${l.reason}`).join(" ") : "No lot is recommended for sale."}${move.length ? ` ${plural(move.length, "other lot")} could move instead.` : ""}`;
      return { text, sources: a.sources, href: "/?at=warehouse&view=ageing", table: table(["Lot", "Grade", "Stock", "Action", "Market"], [...sell, ...move].map((l) => [l.id, l.gradeId, mt(l.currentKg), l.actionLabel, l.market?.name ?? null])) };
    } },
  { id: "trace", about: "which farmers, clusters and lots feed a blend or lot", permission: "genealogy",
    match: [[/\btrace\b|\bgenealogy\b|\borigins?\b/i, 4], [/come(s)? from|came from|made from|\bfeeds?\b|\bwent into\b/i, 4], [/\bfarmers?\b/i, 4], [/\bclusters?\b/i, 2], [/\bbales?\b/i, 2], [/\b(lot[\s-]*\d+|blend\s*[a-z])\b/i, 1], [/\bF-\d{3}\b|\bBC-\d{4}\b/i, 5]],
    run: async (q) => {
      const g = await getGenealogy(), lot = lotIn(q), blend = blendIn(q), code = /\b(F-\d{3}|BC-\d{4})\b/i.exec(q)?.[0].toUpperCase();
      const wanted = code ?? lot;
      const node = (wanted ? g.nodes.find((n) => n.id === wanted || n.label === wanted) : blend ? g.nodes.find((n) => n.kind === "blend" && n.label.toUpperCase().endsWith(` ${blend}`)) : undefined) ?? (wanted || blend ? undefined : g.nodes.find((n) => n.kind === "blend"));
      if (!node) return { text: `There is no record called ${wanted ?? `Blend ${blend}`}.`, table: null, sources: g.sources, href: "/?at=farms&view=origin" };
      const t = traceFrom(g.links, node.id), of = (kind: string) => g.nodes.filter((n) => n.kind === kind && n.id !== node.id && t.nodes.has(n.id));
      const farmers = of("farmer"), bales = of("bale"), greens = of("green"), lots = of("processed"), blends = of("blend");
      // Some views link farmers to clusters by field, others by a graph link. Count both.
      const clusterIds = new Set([...of("cluster").map((c) => c.id), ...farmers.flatMap((f) => (f.clusterId ? [f.clusterId] : []))]);
      const parts = [lots.length && plural(lots.length, "processed lot"), greens.length && plural(greens.length, "green lot"), bales.length && plural(bales.length, "bale card"), farmers.length && plural(farmers.length, "farmer"), clusterIds.size && plural(clusterIds.size, "cluster")].filter((p): p is string => !!p);
      const text = `${node.label} traces to ${list(parts)}${blends.length && node.kind !== "blend" ? `, and goes into ${list(blends.map((b) => b.label))}` : ""}.`;
      const byFarmer = /\bfarmers?\b/i.test(q) && node.kind !== "farmer" && farmers.length > 0;
      return { text: byFarmer && farmers.length > MAX_LISTED ? `${text} The table shows the first ${MAX_LISTED} farmers.` : text, sources: g.sources, href: placeHref({ at: "valley", trace: node.id }), table: byFarmer ? table(["Farmer", "Id", "Cluster"], farmers.slice(0, MAX_LISTED).map((f) => [f.label, f.id, f.clusterId])) : lots.length ? table(["Processed lot", "Weight", "Detail"], lots.map((l) => [l.label, mt(l.kg), l.detail])) : greens.length ? table(["Green lot", "Weight", "Detail"], greens.map((l) => [l.label, mt(l.kg), l.detail])) : null };
    } },
  { id: "traceability", about: "traceability coverage", permission: "genealogy",
    match: [[/traceab/i, 6], [/\bcoverage\b/i, 3]],
    run: async () => {
      const g = await getGenealogy(), c = g.coverage;
      return { text: `${pct(c.pct)} of the leaf used has a farm-level trail: ${mt(c.tracedKg)} of ${mt(c.totalKg)}. The rest was bought before farm-level records began.`, table: null, sources: g.sources, href: "/?at=farms&view=origin" };
    } },
  { id: "rca", about: "why a line is wasting more than planned", permission: "factory",
    match: [[/\bwaste\b/i, 3], [/root cause|\brca\b/i, 5], [/\bwhy\b/i, 1], [/\bline\s*\d\b/i, 2], [/\bmoisture\b/i, 1], [/time to root cause/i, 5]],
    run: async (q) => {
      const f = await getFactory(DAYS), n = lineIn(q);
      const line = (n ? f.lines.find((l) => l.name.endsWith(` ${n}`)) : undefined) ?? [...f.lines].sort((a, b) => b.wastePct - b.wasteLimitPct - (a.wastePct - a.wasteLimitPct))[0]!;
      const r = await getRca(line.id, DAYS);
      if (!r) return { text: `There is no production on ${line.name} in the last ${DAYS} days.`, table: null, sources: f.sources, href: "/?at=factory&view=waste" };
      const head = `${r.line.name} wasted ${pct(r.wastePct, 2)} of its leaf in the last ${DAYS} days, against a limit of ${pct(r.limitPct, 2)}.`;
      if (!r.overLimit) return { text: `${head} It is within its limit.`, sources: r.sources, href: placeHref({ at: "factory", view: "waste", item: line.id }), table: table(["Line", "Waste", "Limit", "Status"], f.lines.map((l) => [l.name, pct(l.wastePct, 2), pct(l.wasteLimitPct, 2), l.statusLabel])) };
      const top = [...r.causes].sort((a, b) => b.sharePct - a.sharePct)[0];
      const lot = r.lot ? ` ${r.lot.id} tested at ${pct(r.lot.moisturePct)} moisture, outside its ${int(r.lot.moistureRange[0])} to ${int(r.lot.moistureRange[1])}% range, and comes from ${list(r.lot.clusterNames)}.` : "";
      const time = r.daysToRootCause !== null ? ` The cause was clear ${plural(r.daysToRootCause, "day")} after waste first went over the limit.` : "";
      return { text: `${head} ${top ? `${top.label} explains ${pct(top.sharePct, 0)} of the excess.` : ""}${lot}${time}`, sources: r.sources, href: placeHref({ at: "factory", view: "waste", item: line.id }), table: table(["Cause", "Points", "Share of excess", "Evidence"], r.causes.map((c) => [c.label, dec2(c.points), pct(c.sharePct, 0), c.evidence])) };
    } },
  { id: "stages", about: "loss at each stage", permission: "journey",
    match: [[/\bstages?\b/i, 5], [/\bloss(es)?\b|\blose\b|\blost\b/i, 3], [/threshing|\bbuying\b|\bstorage\b/i, 3], [/\bjourney\b/i, 4], [/\bwaste\b/i, 1]],
    run: async (q) => {
      const lot = lotIn(q), j = await getJourney(lot);
      if (!j) return { text: `There is no stage data for ${lot ?? "these lots"}. Only processed lots have all stages recorded.`, table: null, sources: [], href: "/?at=plant&view=loss" };
      const worst = [...j.stages].sort((a, b) => b.lossPct - a.lossPct)[0], last = j.stages[j.stages.length - 1];
      return { text: worst && last ? `${worst.name} loses the most, ${pct(worst.lossPct)} of the weight going in. Of every 100 kg bought, ${dec1(last.remainingPer100)} kg is left after ${last.name.toLowerCase()}.` : "There is no stage data for that lot.", sources: j.sources, href: "/?at=plant&view=loss",
        table: j.stages.length ? table(["Stage", "In", "Out", "Loss", "Quality"], j.stages.map((s) => [s.name, mt(s.inputKg), mt(s.outputKg), pct(s.lossPct), Math.round(s.quality)])) : null };
    } },
  { id: "execution", about: "output against plan and the causes", permission: "execution",
    match: [[/under plan|behind plan|below plan|off plan|plan attainment|attainment/i, 5], [/\bplan(ned)?\b/i, 2], [/\bactuals?\b|\boutput\b|\bproduction\b/i, 2], [/\bgap\b/i, 2], [/\bfactory a\b/i, 2], [/\bdowntime\b|\bstops?\b|\bstoppages?\b/i, 3], [/\bwhy\b/i, 1]],
    run: async () => {
      const e = await getExecution(DAYS), causes = [...e.causes].sort((a, b) => b.points - a.points);
      const text = `${e.factory.name} made ${pct(e.factory.attainmentPct)} of plan from ${day(e.from)} to ${day(e.to)}: ${msticks(e.factory.actual)} of ${msticks(e.factory.plan)} sticks. ${causes.slice(0, 2).map((c) => `${c.label} cost ${dec1(c.points)} points.`).join(" ")}`;
      return { text, sources: e.sources, href: "/?at=factory&view=plan", table: table(["Cause", "Lost sticks", "Points", "Detail"], causes.map((c) => [c.label, msticks(c.msticks), dec1(c.points), c.detail])) };
    } },
  { id: "markets", about: "shipments against demand by market", permission: "shipments",
    match: [[/\bmarkets?\b/i, 3], [/\bship(ment|ments|ped|ping)?\b/i, 4], [/north-?east|south-?east|brazil south/i, 4]],
    run: async () => {
      const e = await getExecution(DAYS), worst = [...e.markets].sort((a, b) => a.attainmentPct - b.attainmentPct)[0];
      return { text: worst ? `${worst.name} is furthest behind: shipments were ${pct(worst.attainmentPct)} of demand in ${dayYear(e.marketMonth).replace(/^\d+ /, "")}.` : "There are no shipments to compare.", sources: e.sources, href: "/?at=markets&view=shipped",
        table: table(["Market", "Demand", "Shipped", "Share", "Status"], e.markets.map((m) => [m.name, msticks(m.plan), msticks(m.actual), pct(m.attainmentPct), m.statusLabel])) };
    } },
  { id: "obsolete", about: "old pack material at risk from a pack change", permission: "materials",
    match: [[/obsole(te|scence)/i, 6], [/pack (change|design)|old (pack|design|material|stock|board|foil)|new design/i, 6], [/write[\s-]?off|run[\s-]?down|health warning/i, 5]],
    run: async () => {
      const m = await getMaterials(), old = m.materials.filter((x) => x.obsolete);
      const text = old.length ? old.map(({ name, unit, obsolete: o }) => `${name} is replaced on ${dayYear(o!.on)} (${o!.reason.toLowerCase()}). At the planned rate ${dec1(o!.leftover)} ${unit} would be left over, worth ${usd(o!.leftoverUsd)}. ${o!.recommendation}`).join(" ") : "No material is due to be replaced.";
      return { text, sources: m.sources, href: "/?at=factory&view=materials", table: old.length ? table(["Material", "Stock", "Needed until change", "Left over", "Value"], old.map((x) => [x.name, dec1(x.stock), dec1(x.obsolete!.needUntil), dec1(x.obsolete!.leftover), usd(x.obsolete!.leftoverUsd)])) : null };
    } },
  { id: "materials", about: "packaging and stamp cover", permission: "materials",
    match: [[/\bfoil\b|\bstamps?\b|\bfilm\b|\bfilters?\b|\bpaper\b|\bboard\b|\bblanks?\b/i, 5], [/\bmaterials?\b|\bpackaging\b/i, 4], [/run(s|ning)? out|days of cover|how long|\blast\b/i, 2], [/\bshort(age|ages)?\b/i, 2], [/purchase orders?|\bon order\b/i, 3]],
    run: async (q) => {
      const m = await getMaterials(), asked = m.materials.filter((x) => new RegExp(`\\b(${x.type.replace(/s$/i, "")}|${x.id})s?\\b`, "i").test(q));
      const shown = asked.length ? asked : m.materials.filter((x) => x.status === "bad" || x.status === "warn");
      const say = (x: (typeof shown)[number]) => `${x.name} ${x.beyondHorizon ? `covers the plan to ${dayYear(m.horizonTo)}` : `covers ${plural(Math.floor(x.coverDays), "production day")}${x.runsOutOn ? ` and runs out on ${dayYear(x.runsOutOn)}` : ""}`}.${x.shortDays > 0 ? ` ${x.nextPo ? `The next order, ${x.nextPo.id}, is due on ${dayYear(x.nextPo.dueOn)}, leaving` : "That leaves"} ${plural(x.shortDays, "production day")} short.` : ""} ${x.status === "good" ? "" : x.action}`.trim();
      return { text: shown.length ? shown.slice(0, 3).map(say).join(" ") : "No material is short.", sources: m.sources, href: "/?at=factory&view=materials",
        table: shown.length ? table(["Material", "Days of cover", "Runs out", "Next order", "Days short"], shown.map((x) => [x.name, x.beyondHorizon ? "Beyond plan" : Math.floor(x.coverDays), x.runsOutOn ? dayYear(x.runsOutOn) : null, x.nextPo ? dayYear(x.nextPo.dueOn) : null, x.shortDays])) : null };
    } },
  { id: "procurement", about: "leaf bought against the procurement plan", permission: "overview",
    match: [[/procure/i, 6], [/\b(bought|buy|purchas\w*)\b/i, 3], [/\bcrop\b/i, 2]],
    run: async (_q, role) => {
      const k = (await getOverview(role)).kpis.find((x) => x.id === "procurement");
      return k ? { text: `${k.label}: ${k.display}. ${k.detail.replace(/\.?$/, ".")}`, table: null, sources: k.sources, href: k.href } : { text: "Your role does not include procurement figures.", table: null, sources: [], href: "/" };
    } },
  { id: "network", about: "leaf and product flows between sites", permission: "network",
    match: [[/\bnetwork\b|\bflows?\b/i, 5], [/\bdelayed\b/i, 4]],
    run: async () => {
      const n = await getNetwork(), name = new Map(n.sites.map((s) => [s.id, s.name])), off = n.flows.filter((f) => f.status !== "on_plan");
      const label = { on_plan: "On plan", at_risk: "At risk", delayed: "Delayed" } as const, late = off.filter((f) => f.status === "delayed");
      return { text: `${int(off.length)} of ${int(n.flows.length)} flows are off plan, ${int(late.length)} of them delayed.${late[0] ? ` ${name.get(late[0].from)} to ${name.get(late[0].to)}: ${late[0].reason}` : ""}`, sources: n.sources, href: "/?at=valley",
        table: off.length ? table(["From", "To", "Status", "Reason"], off.map((f) => [name.get(f.from) ?? f.from, name.get(f.to) ?? f.to, label[f.status], f.reason])) : null };
    } },
  { id: "sync", about: "data freshness and read-only status", permission: "sync",
    match: [[/\bsync(ed)?\b|\brefresh(ed)?\b|\bfetch(ed)?\b/i, 5], [/\bkinaxis\b/i, 2], [/read[\s-]?only|write back/i, 4], [/\b(fresh|up to date|last update)/i, 4], [/live data|real data|illustrative/i, 5]],
    run: async (_q, role) => {
      const s = await getSyncView(role);
      return { text: `Kinaxis access is read only and the current source is: ${s.modeLabel.replace(/\.$/, "")}. ${s.lastSuccessAt ? `The local copy was last refreshed at ${s.lastSuccessAt.slice(11, 16)} UTC on ${dayYear(s.lastSuccessAt)}, and refreshes every hour.` : "No refresh has completed yet."} All figures are illustrative, not BAT data.`, sources: [{ system: "Platform", detail: "sync log" }], href: "/",
        table: table(["Data", "Rows", "Fetched (UTC)", "Result"], s.kinaxis.map((k) => [k.label, k.rows, k.at.slice(0, 16).replace("T", " "), k.ok ? "OK" : "Failed"])) };
    } },
  { id: "overview", about: "what needs attention", permission: "overview",
    match: [[/\balerts?\b|\battention\b|\bpriorit/i, 5], [/\bsummar/i, 5], [/\bkpis?\b|\bhow are we doing\b/i, 5], [/what should (i|we)|\btoday\b|\bthis week\b/i, 3], [/\bproblems?\b|\bissues?\b/i, 3]],
    run: async (_q, role) => {
      const o = await getOverview(role), bad = o.alerts.filter((a) => a.severity === "bad");
      const first = [...bad, ...o.alerts.filter((a) => a.severity === "warn")].slice(0, 3);
      return { text: first.length ? `${plural(o.alerts.length, "alert")} open, ${int(bad.length)} urgent. ${first.map((a) => `${a.title.replace(/\.$/, "")}.`).join(" ")}` : "Nothing needs attention.", sources: [{ system: "Platform", detail: "alerts across the modules your role can see" }], href: "/",
        table: table(["KPI", "Value", "Status"], o.kpis.map((k) => [k.label, k.display, k.statusLabel])) };
    } },
];

const MIN_SCORE = 3;
/** Best matching intents first. Ties keep the order above. */
export function matchIntents(question: string): Intent[] {
  return INTENTS.map((intent) => ({ intent, score: intent.match.reduce((s, [re, w]) => s + (re.test(question) ? w : 0), 0) }))
    .filter((s) => s.score >= MIN_SCORE).sort((a, b) => b.score - a.score).map((s) => s.intent);
}
