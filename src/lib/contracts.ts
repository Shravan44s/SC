/**
 * Response shapes of every API route. Modules return these; screens and scenes read them.
 * Weights are kg, volumes are million sticks (msticks), shares and rates are percent unless named otherwise.
 */
import type { Permission, Role } from "./access";

export type Status = "good" | "warn" | "bad" | "neutral";
export interface Source { system: string; detail: string }
export interface Blend { id: string; name: string }

/* GET /api/session */
export interface SessionView { role: Role; asOf: string }

/* GET /api/overview */
export type KpiId = "wasteByStage" | "leafAtRisk" | "traceability" | "safetyBreaches" | "procurement" | "attainment" | "materialShortage" | "timeToRootCause";
export interface Kpi {
  id: KpiId; label: string; value: number; unit: string; display: string; detail: string; status: Status; statusLabel: string; href: string; permission: Permission; sources: Source[];
}
export interface Alert { id: string; severity: Exclude<Status, "good" | "neutral">; title: string; detail: string; action: string; href: string; permission: Permission; module: string }
export interface OverviewView { asOf: string; kpis: Kpi[]; alerts: Alert[]; network: NetworkView }

/* GET /api/network */
export type SiteKind = "cluster" | "plant" | "warehouse" | "factory" | "market";
export interface NetworkSite { id: string; name: string; kind: SiteKind; country: string; lat: number; lng: number; summaryOnly: boolean; status: Status; stats: { label: string; value: string }[]; href: string | null }
export type FlowStatus = "on_plan" | "at_risk" | "delayed";
export interface NetworkFlow { id: string; from: string; to: string; kind: "leaf" | "product"; volume: number; unit: "MT" | "M sticks"; /** 0 to 1 within its kind, for line width. */ weight: number; status: FlowStatus; reason: string; summaryOnly: boolean }
export interface NetworkView { sites: NetworkSite[]; flows: NetworkFlow[]; sources: Source[] }

/* GET /api/demand */
export interface BlendDemand { blend: Blend; demandKg: number; yieldPct: number; leafNeededKg: number; availableKg: number; offGradeKg: number; gapKg: number; byGrade: { gradeId: string; gradeName: string; sharePct: number; needKg: number; availableKg: number; gapKg: number }[] }
export interface GradeCover { gradeId: string; gradeName: string; needKg: number; availableKg: number; gapKg: number; kinaxisTargetKg: number; amaxTargetKg: number; amaxLevelKg: number; status: Status; statusLabel: string; breach: ("Kinaxis" | "AMAX")[]; targetsDiffer: boolean;
  /** Next quarter's need spread evenly over its weeks, and how many of those weeks the stock lasts. */
  weeklyNeedKg: number; coverWeeks: number; kinaxisWeeks: number; amaxWeeks: number; quarterWeeks: number;
  /** The day stock falls to the Kinaxis safety target at the weekly need. Null when it never does within a year. */
  safetyHitOn: string | null }
export interface DemandView { quarter: { from: string; to: string; label: string }; blends: BlendDemand[]; grades: GradeCover[]; monthly: { month: string; blendId: string; leafKg: number }[]; sources: Source[] }

/* GET /api/ageing */
export type ActionKind = "use_first" | "transfer" | "other_blend" | "sell" | "hold" | "not_started";
export interface LotAgeing {
  id: string; kind: "green" | "processed"; gradeId: string; gradeName: string; offGrade: boolean; blend: Blend | null; origin: string[]; cropYear: number; currentKg: number; valueUsd: number;
  ageMonths: number; windowOpens: string | null; windowCloses: string | null; daysLeft: number | null; moisturePct: number | null; moistureRange: [number, number];
  /** Store humidity, and the most a dry store allows: above it the lot is flagged to move. */
  humidityPct: number; humidityMaxPct: number; tempC: number; warehouse: string; aisle: number; bay: number;
  score: number | null; parts: { label: string; points: number; max: number; detail: string }[]; status: Status; statusLabel: string;
  plannedFrom: string | null; plannedTo: string | null; proposedFrom: string | null; proposedTo: string | null;
  action: ActionKind; actionLabel: string; reason: string; market: { name: string; usdPerKg: number; valueUsd: number } | null;
}
/** A lot that will still hold leaf when its ageing window closes, and what saves the most of it. */
export interface ShelfLot {
  id: string; gradeName: string; kg: number; windowCloses: string; daysLeft: number; bookUsdPerKg: number;
  /** Leaf still in the lot on the day the window closes: on today's plan, and if the lot is used first. */
  leftOnPlanKg: number; leftIfFirstKg: number; atRiskUsd: number;
  /** Outlets that take this grade, best net value first. */
  outlets: { name: string; usdPerKg: number; valueUsd: number }[];
  advice: "use_first" | "sell" | "use_first_then_sell"; adviceText: string; savedUsd: number;
}
export interface AgeingView { lots: LotAgeing[]; atRiskKg: number; atRiskUsd: number; totalKg: number; grades: { id: string; name: string }[]; shelf: ShelfLot[]; sources: Source[] }

/* GET /api/genealogy */
export type NodeKind = "cluster" | "farmer" | "bale" | "green" | "processed" | "blend";
/** What a bale card records, as fields. Only on bale nodes. */
export interface BaleCard { bales: number; grade: string; moisturePct: number; boughtOn: string }
export interface GraphNode { id: string; kind: NodeKind; label: string; kg: number; detail: string; clusterId: string | null; offGrade?: boolean; bale?: BaleCard }
export interface GraphLink { from: string; to: string; kg: number }
export interface GenealogyView { nodes: GraphNode[]; links: GraphLink[]; coverage: { tracedKg: number; totalKg: number; pct: number }; sources: Source[] }

/* GET /api/journey?lot=LOT-17   (no lot = all processed lots) */
export interface JourneyStage { seq: number; name: "Buying" | "Threshing" | "Storage" | "Blending" | "Manufacturing"; inputKg: number; outputKg: number; lossKg: number; lossPct: number; quality: number; /** What is left of every 100 kg bought, after this stage. */ remainingPer100: number; note: string; plannedLoss: boolean }
export interface JourneyView { lot: string | null; lots: { id: string; label: string }[]; stages: JourneyStage[]; moisture: { date: string; pct: number }[]; sources: Source[] }

/* GET /api/factory?days=30|90|168 */
export interface LineView {
  id: string; name: string; status: Status; statusLabel: string; blends: Blend[]; plannedMsticks: number; actualMsticks: number; attainmentPct: number;
  leafKg: number; plannedLeafKg: number; wasteKg: number; wastePct: number; wasteLimitPct: number; stopMinutes: number;
  machines: { name: string; kind: "maker" | "packer"; stopMinutes: number; topReason: string | null; status: Status }[];
}
export interface FactoryView {
  factory: string; from: string; to: string; days: number; lines: LineView[]; daily: { day: string; lineId: string; wastePct: number; limitPct: number; msticks: number; plannedMsticks: number }[];
  /** Waste by shift and by batch for the planned vs actual tables. */
  shifts: { lineId: string; shift: number; leafKg: number; wastePct: number }[]; batches: { id: string; day: string; lineId: string; blend: string; lots: string[]; leafKg: number; wasteKg: number; wastePct: number; anomaly: boolean }[];
  sources: Source[];
}
/* GET /api/factory/rca?line=L2&days=30 */
export interface RcaCause { id: "lot" | "restarts" | "other"; label: string; points: number; sharePct: number; evidence: string; lotId: string | null }
export interface RcaView {
  line: { id: string; name: string }; from: string; to: string; overLimit: boolean; wastePct: number; limitPct: number; excessPoints: number; excessKg: number; causes: RcaCause[];
  lot: { id: string; gradeName: string; moisturePct: number; moistureRange: [number, number]; clusterNames: string[]; farmers: { id: string; name: string; clusterId: string; kg: number; moisturePct: number }[]; farmerCount: number; ratePctWith: number; ratePctWithout: number; batchesWith: number; batchesWithout: number } | null;
  detectedOn: string | null; explainedOn: string | null; daysToRootCause: number | null; actions: string[]; narrative: Narrative; sources: Source[];
}

/* GET /api/shipments?days=30|90|168 */
export type ShipmentsView = Pick<ExecutionView, "marketMonth" | "markets" | "marketSkus" | "skus" | "sources">;

/* GET /api/execution?days=30|90|168 */
export interface PlanRow { id: string; name: string; plan: number; actual: number; gap: number; attainmentPct: number; status: Status; statusLabel: string }
export interface ExecutionView {
  from: string; to: string; factory: PlanRow; lines: PlanRow[]; skus: PlanRow[]; /** Shipments against demand, last full month. */ markets: PlanRow[]; marketMonth: string;
  /** The same month split by region and SKU. `market` matches a `markets` row name. */
  marketSkus: { market: string; skuId: string; name: string; blend: Blend; plan: number; actual: number; attainmentPct: number; status: Status; statusLabel: string }[];
  causes: { id: string; label: string; lineId: string | null; msticks: number; points: number; detail: string }[]; weekly: { week: string; plan: number; actual: number }[]; narrative: Narrative; sources: Source[];
}

/* GET /api/materials */
export interface MaterialRow {
  id: string; name: string; type: string; unit: string; stock: number; onOrder: number; need30: number; dailyUse: number; coverDays: number; /** True when stock outlasts the planning horizon. */ beyondHorizon: boolean;
  runsOutOn: string | null; nextPo: { id: string; qty: number; dueOn: string; supplier: string } | null; shortDays: number; status: Status; statusLabel: string; action: string;
  obsolete: { on: string; replacedBy: string; reason: string; needUntil: number; leftover: number; leftoverUsd: number; extraDaysToUse: number; recommendation: string } | null;
  projection: { day: string; stock: number }[];
}
export interface MaterialsView { horizonTo: string; materials: MaterialRow[]; stamps: MaterialRow; shortageDays: number; obsoleteUsd: number; sources: Source[] }

/* GET /api/sync, POST /api/sync */
export interface SyncView {
  mode: "fixture" | "postgres" | "http"; modeLabel: string; readOnly: true; canRun: boolean; lastSuccessAt: string | null; nextRunInMinutes: number;
  kinaxis: { operation: string; label: string; rows: number; at: string; durationMs: number; ok: boolean; error: string | null }[]; log: { id: number; at: string; operation: string; transport: string; rows: number; durationMs: number; ok: boolean; error: string | null }[];
  sources: { source: string; at: string; rows: number; illustrative: boolean }[];
}

/* AI */
export interface Narrative { text: string; by: "ai" | "template" }
/* POST /api/assistant { question } ; GET /api/summary -> Narrative & { sources } */
export interface AssistantAnswer { answer: string; by: "ai" | "template"; table: { columns: string[]; rows: (string | number | null)[][] } | null; sql: string | null; sources: Source[]; href: string | null }

/* GET /api/track?id=BC-0012|F-001|LOT-12|B-261210-L2|X1   and   GET /api/track/items */
export type TrackKind = "farmer" | "bale" | "green" | "processed" | "batch" | "sku";
export type TrackStage = "Farm" | "Buying" | "Threshing" | "Ageing" | "Line" | "Market";
/** What is wrong at a stop, why, and what to do. */
export interface TrackProblem {
  what: string; causes: string[]; fixes: string[];
  /** Money the fix protects, and what that figure is. Null where none can be worked out. */
  valueUsd: number | null; valueLabel: string | null; /** Act before this date. */ by: string | null;
}
/** One stop on the item's way from farm to market. `reached` is false for a stop the leaf has not got to yet. */
export interface TrackStep {
  stage: TrackStage; title: string; when: string | null; reached: boolean; status: Status; statusLabel: string;
  /** Leaf in and out at this stop, for the whole lot it travels in. Null where no figure applies. */
  inputKg: number | null; outputKg: number | null; lossKg: number | null; lossPct: number | null; quality: number | null;
  facts: { label: string; value: string }[]; note: string | null;
  problem: TrackProblem | null;
  /** Where this stop is in the 3D view: a stop and its drill path. */
  place: { at: "farms" | "plant" | "warehouse" | "factory" | "markets"; path: string[] } | null;
}
export interface TrackView {
  id: string; kind: TrackKind; label: string; summary: string; status: Status;
  /** Index of the step the searched item itself belongs to. */
  focus: number; steps: TrackStep[];
  /** Of every 100 kg bought, what is left after the last reached stop. */
  keptPer100: number | null; sources: Source[];
}
export interface TrackItem { id: string; kind: TrackKind; label: string; detail: string; /** Set when the item has a problem worth opening. */ flag?: { status: Status; label: string } }

/* GET /api/actions   (filtered to the caller's role) */
export type ActionArea = "ageing" | "waste" | "materials" | "cover";
/** One thing to do, with the money it protects or recovers and how that figure is worked out. */
export interface BoardAction {
  id: string; area: ActionArea; title: string; step: string; why: string; valueUsd: number; basis: string; status: Status; due: string | null;
  place: { at: "farms" | "plant" | "warehouse" | "factory" | "markets"; view: string; path: string[] }; permission: Permission;
}
export interface ActionBoardView { actions: BoardAction[]; totalUsd: number; sources: Source[] }

/* GET /api/alerts   (filtered to the caller's role; polled, so a new id is a new alert) */
export type AlertKind = "high_risk" | "wet_delivery";
export interface LiveAlert {
  /** Stable for one event: the same lot or delivery keeps its id on every call. */
  id: string; kind: AlertKind; severity: "bad" | "warn"; /** The day it happened. Null when the records cannot tell. */ at: string | null;
  title: string; detail: string; action: string; href: string; permission: Permission;
}
export interface AlertsView { asOf: string; alerts: LiveAlert[]; sources: Source[] }

/* GET /api/suppliers */
/** One supplier's record: a cluster, or a farmer inside it. Scored on what buying and threshing show about their leaf. */
export interface SupplierScore {
  id: string; name: string; clusterId: string; kind: "cluster" | "farmer"; deliveries: number; kg: number;
  moisturePct: number; wetSharePct: number; offGradeSharePct: number; qualityScore: number;
  threshingLossPct: number | null; factoryWastePct: number | null;
  score: number; status: Status; statusLabel: string; parts: { label: string; points: number; max: number; detail: string }[]; note: string;
}
export interface SupplierView { clusters: SupplierScore[]; farmers: SupplierScore[]; factoryWastePct: number; threshingLossPct: number; sources: Source[] }

/* GET /api/seasons */
export type SeasonMeasure = "moisture" | "wet" | "score" | "weight";
/** "none": no delivery this crop yet. "new": nothing last crop to compare with. Weight never gets better or worse, as the plan sets it. */
export type SeasonVerdict = "better" | "same" | "worse" | "none" | "new";
/** One crop's leaf from a cluster or farmer. Averages are weighted by kilos. */
export interface SeasonFigures { deliveries: number; wetDeliveries: number; farmers: number; kg: number; moisturePct: number; wetSharePct: number; qualityScore: number; /** Null until threshed. */ threshingLossPct: number | null }
export interface SeasonRow {
  id: string; name: string; clusterId: string; /** Null when nothing was delivered that crop, never a row of zeros. */ last: SeasonFigures | null; now: SeasonFigures | null;
  /** This crop less last crop, from the rounded figures. Null unless both exist. */ change: Record<SeasonMeasure, number> | null;
  verdict: Record<Exclude<SeasonMeasure, "weight">, SeasonVerdict>;
}
export interface SeasonView {
  lastCrop: number; thisCrop: number; /** This crop's buying plan. Null when there is none. */ planKg: number | null;
  headline: string; detail: string; /** The cluster the headline is about. */ leadId: string;
  /** A smaller change than this counts as the same. */ deadBand: Record<Exclude<SeasonMeasure, "weight">, number>;
  total: SeasonRow; clusters: SeasonRow[]; farmers: SeasonRow[]; sources: Source[];
}

/* GET /api/report   (filtered to the caller's role; GET /api/report/pdf draws the same data on one A4 page) */
export type ReportFigureId = "bought" | "wet" | "store" | "risk";
/** `change` is only set where dated records give the week before. Stock and risk have no history, so they never show one. */
export interface ReportFigure { id: ReportFigureId; label: string; value: number; display: string; detail: string; change: string | null; bad: boolean }
export interface ReportAction { id: string; title: string; step: string; valueUsd: number; due: string | null }
export interface ReportDelivery { id: string; day: string; farmer: string; cluster: string; kg: number; moisturePct: number; wet: boolean }
export interface ReportLoss { name: JourneyStage["name"]; lossPct: number; plannedLoss: boolean }
export interface ReportView {
  asOf: string; from: string; to: string; range: string; role: Role; roleLabel: string; fileName: string; headline: string;
  figures: ReportFigure[]; actions: ReportAction[];
  /** Null when the role sees no buying data. `note` sums up what the rows leave out. */
  week: { deliveries: ReportDelivery[]; note: string | null } | null;
  /** The lot whose ageing window closes soonest, in words. */ nextLot: string | null;
  /** Every lot so far, not just this week. Null when the role does not see losses. */ loss: { stages: ReportLoss[]; note: string } | null;
  sources: Source[];
}
