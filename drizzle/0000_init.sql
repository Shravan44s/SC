CREATE TABLE "amax_levels" (
	"grade_id" text NOT NULL,
	"location" text NOT NULL,
	"target_kg" double precision NOT NULL,
	"level_kg" double precision NOT NULL,
	CONSTRAINT "amax_levels_grade_id_location_pk" PRIMARY KEY("grade_id","location")
);
--> statement-breakpoint
CREATE TABLE "app_meta" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bale_cards" (
	"id" text PRIMARY KEY NOT NULL,
	"farmer_id" text NOT NULL,
	"lot_id" text NOT NULL,
	"grade_id" text NOT NULL,
	"bought_on" date NOT NULL,
	"bale_count" integer NOT NULL,
	"weight_kg" double precision NOT NULL,
	"moisture_pct" double precision NOT NULL,
	"quality_score" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "batch_inputs" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" text NOT NULL,
	"lot_id" text,
	"grade_id" text NOT NULL,
	"kg" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blend_batches" (
	"id" text PRIMARY KEY NOT NULL,
	"blend_id" text NOT NULL,
	"line_id" text NOT NULL,
	"day" date NOT NULL,
	"leaf_kg" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blend_recipe" (
	"blend_id" text NOT NULL,
	"grade_id" text NOT NULL,
	"share" double precision NOT NULL,
	CONSTRAINT "blend_recipe_blend_id_grade_id_pk" PRIMARY KEY("blend_id","grade_id")
);
--> statement-breakpoint
CREATE TABLE "blends" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"process_yield" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clusters" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consumption_plan" (
	"day" date NOT NULL,
	"line_id" text NOT NULL,
	"blend_id" text NOT NULL,
	"leaf_kg" double precision NOT NULL,
	"waste_pct" double precision NOT NULL,
	CONSTRAINT "consumption_plan_day_line_id_blend_id_pk" PRIMARY KEY("day","line_id","blend_id")
);
--> statement-breakpoint
CREATE TABLE "demand_plan" (
	"month" date NOT NULL,
	"market" text NOT NULL,
	"sku_id" text NOT NULL,
	"blend_id" text NOT NULL,
	"msticks" double precision NOT NULL,
	"blend_kg" double precision NOT NULL,
	CONSTRAINT "demand_plan_month_market_sku_id_pk" PRIMARY KEY("month","market","sku_id")
);
--> statement-breakpoint
CREATE TABLE "factory_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"factory" text NOT NULL,
	"waste_limit_pct" double precision NOT NULL,
	"restart_allowance_pct" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "farmers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"cluster_id" text NOT NULL,
	"hectares" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grades" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"window_min_months" double precision NOT NULL,
	"window_max_months" double precision NOT NULL,
	"moisture_min" double precision NOT NULL,
	"moisture_max" double precision NOT NULL,
	"usd_per_kg" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kinaxis_sync_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"operation" text NOT NULL,
	"transport" text NOT NULL,
	"rows" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"ok" boolean NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "lab_samples" (
	"id" serial PRIMARY KEY NOT NULL,
	"lot_id" text NOT NULL,
	"sampled_on" date NOT NULL,
	"moisture_pct" double precision NOT NULL,
	"nicotine_pct" double precision NOT NULL,
	"sugar_pct" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leaf_lots" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"grade_id" text NOT NULL,
	"crop_year" integer NOT NULL,
	"blend_id" text,
	"created_on" date NOT NULL,
	"initial_kg" double precision NOT NULL,
	"current_kg" double precision NOT NULL,
	"off_grade" boolean NOT NULL,
	"warehouse" text NOT NULL,
	"aisle" integer NOT NULL,
	"bay" integer NOT NULL,
	"humidity_pct" double precision NOT NULL,
	"temp_c" double precision NOT NULL,
	"planned_seq" integer
);
--> statement-breakpoint
CREATE TABLE "lot_links" (
	"from_lot" text NOT NULL,
	"to_lot" text NOT NULL,
	"kg" double precision NOT NULL,
	CONSTRAINT "lot_links_from_lot_to_lot_pk" PRIMARY KEY("from_lot","to_lot")
);
--> statement-breakpoint
CREATE TABLE "machine_stops" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"line_id" text NOT NULL,
	"shift" integer NOT NULL,
	"machine" text NOT NULL,
	"reason" text NOT NULL,
	"category" text NOT NULL,
	"minutes" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "materials" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"unit" text NOT NULL,
	"usd_per_unit" double precision NOT NULL,
	"stock" double precision NOT NULL,
	"lead_time_days" integer NOT NULL,
	"obsolete_on" date,
	"replaced_by" text,
	"change_reason" text
);
--> statement-breakpoint
CREATE TABLE "pack_bom" (
	"sku_id" text NOT NULL,
	"material_id" text NOT NULL,
	"qty_per_thousand_packs" double precision NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	CONSTRAINT "pack_bom_sku_id_material_id_valid_from_pk" PRIMARY KEY("sku_id","material_id","valid_from")
);
--> statement-breakpoint
CREATE TABLE "processing_steps" (
	"id" serial PRIMARY KEY NOT NULL,
	"lot_id" text NOT NULL,
	"stage" text NOT NULL,
	"seq" integer NOT NULL,
	"started_on" date NOT NULL,
	"input_kg" double precision NOT NULL,
	"output_kg" double precision NOT NULL,
	"quality_score" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "production_actuals" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"line_id" text NOT NULL,
	"shift" integer NOT NULL,
	"sku_id" text NOT NULL,
	"batch_id" text NOT NULL,
	"msticks" double precision NOT NULL,
	"leaf_kg" double precision NOT NULL,
	"waste_kg" double precision NOT NULL,
	"restart_waste_kg" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "production_plan" (
	"day" date NOT NULL,
	"line_id" text NOT NULL,
	"sku_id" text NOT NULL,
	"msticks" double precision NOT NULL,
	CONSTRAINT "production_plan_day_line_id_sku_id_pk" PRIMARY KEY("day","line_id","sku_id")
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"material_id" text NOT NULL,
	"qty" double precision NOT NULL,
	"due_on" date NOT NULL,
	"supplier" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "safety_stock_targets" (
	"grade_id" text PRIMARY KEY NOT NULL,
	"target_kg" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"id" serial PRIMARY KEY NOT NULL,
	"month" date NOT NULL,
	"market" text NOT NULL,
	"sku_id" text NOT NULL,
	"msticks" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"country" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"summary_only" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skus" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"blend_id" text NOT NULL,
	"grams_per_stick" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_sync_log" (
	"source" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"rows" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "summary_flows" (
	"from_site" text NOT NULL,
	"to_site" text NOT NULL,
	"kind" text NOT NULL,
	"volume_mt" double precision NOT NULL,
	"plan_mt" double precision NOT NULL,
	CONSTRAINT "summary_flows_from_site_to_site_pk" PRIMARY KEY("from_site","to_site")
);
--> statement-breakpoint
CREATE TABLE "supply_plan" (
	"crop_year" integer NOT NULL,
	"grade_id" text NOT NULL,
	"procurement_kg" double precision NOT NULL,
	CONSTRAINT "supply_plan_crop_year_grade_id_pk" PRIMARY KEY("crop_year","grade_id")
);
--> statement-breakpoint
ALTER TABLE "bale_cards" ADD CONSTRAINT "bale_cards_farmer_id_farmers_id_fk" FOREIGN KEY ("farmer_id") REFERENCES "public"."farmers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farmers" ADD CONSTRAINT "farmers_cluster_id_clusters_id_fk" FOREIGN KEY ("cluster_id") REFERENCES "public"."clusters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaf_lots" ADD CONSTRAINT "leaf_lots_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bale_cards_lot" ON "bale_cards" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX "bale_cards_farmer" ON "bale_cards" USING btree ("farmer_id");--> statement-breakpoint
CREATE INDEX "inputs_batch" ON "batch_inputs" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "inputs_lot" ON "batch_inputs" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX "batches_day" ON "blend_batches" USING btree ("day");--> statement-breakpoint
CREATE INDEX "stops_day" ON "machine_stops" USING btree ("day","line_id");--> statement-breakpoint
CREATE INDEX "steps_lot" ON "processing_steps" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX "actuals_day" ON "production_actuals" USING btree ("day","line_id");