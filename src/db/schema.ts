import { boolean, date, doublePrecision, index, integer, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";

const num = (name: string) => doublePrecision(name).notNull();

/* ── Agri360 ─────────────────────────────────────────────── */
export const clusters = pgTable("clusters", {
  id: text("id").primaryKey(), name: text("name").notNull(), country: text("country").notNull(),
  lat: num("lat"), lng: num("lng"),
});
export const farmers = pgTable("farmers", {
  id: text("id").primaryKey(), name: text("name").notNull(),
  clusterId: text("cluster_id").notNull().references(() => clusters.id), hectares: num("hectares"),
});
export const grades = pgTable("grades", {
  id: text("id").primaryKey(), name: text("name").notNull(),
  windowMinMonths: num("window_min_months"), windowMaxMonths: num("window_max_months"),
  moistureMin: num("moisture_min"), moistureMax: num("moisture_max"), usdPerKg: num("usd_per_kg"),
});
/** One farmer delivery, usually several bales. */
export const baleCards = pgTable("bale_cards", {
  id: text("id").primaryKey(), farmerId: text("farmer_id").notNull().references(() => farmers.id),
  lotId: text("lot_id").notNull(), gradeId: text("grade_id").notNull(), boughtOn: date("bought_on").notNull(),
  baleCount: integer("bale_count").notNull(), weightKg: num("weight_kg"), moisturePct: num("moisture_pct"), qualityScore: num("quality_score"),
}, (t) => [index("bale_cards_lot").on(t.lotId), index("bale_cards_farmer").on(t.farmerId)]);

/* ── SAP stock, lots, movements ──────────────────────────── */
export const leafLots = pgTable("leaf_lots", {
  id: text("id").primaryKey(), kind: text("kind").$type<"green" | "processed">().notNull(),
  gradeId: text("grade_id").notNull().references(() => grades.id), cropYear: integer("crop_year").notNull(),
  blendId: text("blend_id"), createdOn: date("created_on").notNull(),
  initialKg: num("initial_kg"), currentKg: num("current_kg"), offGrade: boolean("off_grade").notNull(),
  warehouse: text("warehouse").notNull(), aisle: integer("aisle").notNull(), bay: integer("bay").notNull(),
  humidityPct: num("humidity_pct"), tempC: num("temp_c"),
  /** Order in which the current blend plan uses this lot within its grade. Null = not allocated. */
  plannedSeq: integer("planned_seq"),
});
/** Many-to-many links at threshing: one green lot can feed several processed lots. */
export const lotLinks = pgTable("lot_links", {
  fromLot: text("from_lot").notNull(), toLot: text("to_lot").notNull(), kg: num("kg"),
}, (t) => [primaryKey({ columns: [t.fromLot, t.toLot] })]);
export const processingSteps = pgTable("processing_steps", {
  id: serial("id").primaryKey(), lotId: text("lot_id").notNull(), stage: text("stage").notNull(), seq: integer("seq").notNull(),
  startedOn: date("started_on").notNull(), inputKg: num("input_kg"), outputKg: num("output_kg"),
  qualityScore: num("quality_score"),
}, (t) => [index("steps_lot").on(t.lotId)]);
export const labSamples = pgTable("lab_samples", {
  id: serial("id").primaryKey(), lotId: text("lot_id").notNull(), sampledOn: date("sampled_on").notNull(),
  moisturePct: num("moisture_pct"), nicotinePct: num("nicotine_pct"), sugarPct: num("sugar_pct"),
});

/* ── Products ────────────────────────────────────────────── */
export const blends = pgTable("blends", { id: text("id").primaryKey(), name: text("name").notNull(), processYield: num("process_yield") });
export const blendRecipe = pgTable("blend_recipe", {
  blendId: text("blend_id").notNull(), gradeId: text("grade_id").notNull(), share: num("share"),
}, (t) => [primaryKey({ columns: [t.blendId, t.gradeId] })]);
export const skus = pgTable("skus", {
  id: text("id").primaryKey(), name: text("name").notNull(), blendId: text("blend_id").notNull(), gramsPerStick: num("grams_per_stick"),
});
export const factoryLines = pgTable("factory_lines", {
  id: text("id").primaryKey(), name: text("name").notNull(), factory: text("factory").notNull(), wasteLimitPct: num("waste_limit_pct"),
  /** Part of the waste limit meant for restarts after a stop. */
  restartAllowancePct: num("restart_allowance_pct"),
});

/* ── MES ─────────────────────────────────────────────────── */
export const blendBatches = pgTable("blend_batches", {
  id: text("id").primaryKey(), blendId: text("blend_id").notNull(), lineId: text("line_id").notNull(), day: date("day").notNull(), leafKg: num("leaf_kg"),
}, (t) => [index("batches_day").on(t.day)]);
/** lotId is null where leaf came from stock bought before farm-level records began. */
export const batchInputs = pgTable("batch_inputs", {
  id: serial("id").primaryKey(), batchId: text("batch_id").notNull(), lotId: text("lot_id"), gradeId: text("grade_id").notNull(), kg: num("kg"),
}, (t) => [index("inputs_batch").on(t.batchId), index("inputs_lot").on(t.lotId)]);
export const productionActuals = pgTable("production_actuals", {
  id: serial("id").primaryKey(), day: date("day").notNull(), lineId: text("line_id").notNull(), shift: integer("shift").notNull(),
  skuId: text("sku_id").notNull(), batchId: text("batch_id").notNull(), msticks: num("msticks"), leafKg: num("leaf_kg"),
  wasteKg: num("waste_kg"), restartWasteKg: num("restart_waste_kg"),
}, (t) => [index("actuals_day").on(t.day, t.lineId)]);
export const machineStops = pgTable("machine_stops", {
  id: serial("id").primaryKey(), day: date("day").notNull(), lineId: text("line_id").notNull(), shift: integer("shift").notNull(),
  machine: text("machine").notNull(), reason: text("reason").notNull(), category: text("category").notNull(), minutes: num("minutes"),
}, (t) => [index("stops_day").on(t.day, t.lineId)]);
export const shipments = pgTable("shipments", {
  id: serial("id").primaryKey(), month: date("month").notNull(), market: text("market").notNull(), skuId: text("sku_id").notNull(), msticks: num("msticks"),
});

/* ── SAP materials ───────────────────────────────────────── */
export const materials = pgTable("materials", {
  id: text("id").primaryKey(), name: text("name").notNull(), type: text("type").notNull(), unit: text("unit").notNull(), usdPerUnit: num("usd_per_unit"),
  stock: num("stock"), leadTimeDays: integer("lead_time_days").notNull(), obsoleteOn: date("obsolete_on"), replacedBy: text("replaced_by"), changeReason: text("change_reason"),
});
export const packBom = pgTable("pack_bom", {
  skuId: text("sku_id").notNull(), materialId: text("material_id").notNull(), qtyPerThousandPacks: num("qty_per_thousand_packs"),
  validFrom: date("valid_from").notNull(), validTo: date("valid_to"),
}, (t) => [primaryKey({ columns: [t.skuId, t.materialId, t.validFrom] })]);
export const purchaseOrders = pgTable("purchase_orders", {
  id: text("id").primaryKey(), materialId: text("material_id").notNull(), qty: num("qty"), dueOn: date("due_on").notNull(), supplier: text("supplier").notNull(),
});

/* ── AMAX ────────────────────────────────────────────────── */
export const amaxLevels = pgTable("amax_levels", {
  gradeId: text("grade_id").notNull(), location: text("location").notNull(), targetKg: num("target_kg"), levelKg: num("level_kg"),
}, (t) => [primaryKey({ columns: [t.gradeId, t.location] })]);

/* ── Network context ─────────────────────────────────────── */
export const sites = pgTable("sites", {
  id: text("id").primaryKey(), name: text("name").notNull(), kind: text("kind").notNull(), country: text("country").notNull(),
  lat: num("lat"), lng: num("lng"), summaryOnly: boolean("summary_only").notNull(),
});
export const summaryFlows = pgTable("summary_flows", {
  fromSite: text("from_site").notNull(), toSite: text("to_site").notNull(), kind: text("kind").notNull(), volumeMt: num("volume_mt"), planMt: num("plan_mt"),
}, (t) => [primaryKey({ columns: [t.fromSite, t.toSite] })]);

/* ── Kinaxis, local cache ────────────────────────────────── */
export const demandPlan = pgTable("demand_plan", {
  month: date("month").notNull(), market: text("market").notNull(), skuId: text("sku_id").notNull(), blendId: text("blend_id").notNull(),
  msticks: num("msticks"), blendKg: num("blend_kg"),
}, (t) => [primaryKey({ columns: [t.month, t.market, t.skuId] })]);
export const productionPlan = pgTable("production_plan", {
  day: date("day").notNull(), lineId: text("line_id").notNull(), skuId: text("sku_id").notNull(), msticks: num("msticks"),
}, (t) => [primaryKey({ columns: [t.day, t.lineId, t.skuId] })]);
export const consumptionPlan = pgTable("consumption_plan", {
  day: date("day").notNull(), lineId: text("line_id").notNull(), blendId: text("blend_id").notNull(), leafKg: num("leaf_kg"), wastePct: num("waste_pct"),
}, (t) => [primaryKey({ columns: [t.day, t.lineId, t.blendId] })]);
export const safetyStockTargets = pgTable("safety_stock_targets", { gradeId: text("grade_id").primaryKey(), targetKg: num("target_kg") });
export const supplyPlan = pgTable("supply_plan", {
  cropYear: integer("crop_year").notNull(), gradeId: text("grade_id").notNull(), procurementKg: num("procurement_kg"),
}, (t) => [primaryKey({ columns: [t.cropYear, t.gradeId] })]);
export const kinaxisSyncLog = pgTable("kinaxis_sync_log", {
  id: serial("id").primaryKey(), at: timestamp("at", { withTimezone: true }).notNull(), operation: text("operation").notNull(), transport: text("transport").notNull(),
  rows: integer("rows").notNull(), durationMs: integer("duration_ms").notNull(), ok: boolean("ok").notNull(), error: text("error"),
});
export const sourceSyncLog = pgTable("source_sync_log", {
  source: text("source").primaryKey(), at: timestamp("at", { withTimezone: true }).notNull(), rows: integer("rows").notNull(),
});
export const appMeta = pgTable("app_meta", { key: text("key").primaryKey(), value: text("value").notNull() });
