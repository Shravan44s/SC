-- Views the assistant may query. Column names say their unit. Farmer names are left out on purpose.
create or replace view ai_demand as
  select d.month, d.market, b.name as blend, s.name as sku, d.msticks as million_sticks, d.blend_kg / b.process_yield as leaf_needed_kg
  from demand_plan d join blends b on b.id = d.blend_id join skus s on s.id = d.sku_id;
--> split
create or replace view ai_grade_stock as
  select g.id as grade, g.name as grade_name, coalesce(sum(l.current_kg) filter (where l.kind = 'processed' and not l.off_grade), 0) as stock_kg, max(t.target_kg) as kinaxis_target_kg
  from grades g left join leaf_lots l on l.grade_id = g.id left join safety_stock_targets t on t.grade_id = g.id group by g.id, g.name;
--> split
create or replace view ai_lots as
  select l.id as lot, l.kind, l.grade_id as grade, b.name as blend, l.crop_year, l.created_on, l.current_kg, l.off_grade, l.warehouse, l.humidity_pct,
    (l.created_on + make_interval(months => g.window_max_months::int))::date as window_closes_on,
    (select s.moisture_pct from lab_samples s where s.lot_id = l.id order by s.sampled_on desc limit 1) as moisture_pct, l.current_kg * g.usd_per_kg as value_usd
  from leaf_lots l join grades g on g.id = l.grade_id left join blends b on b.id = l.blend_id;
--> split
create or replace view ai_deliveries as
  select c.id as bale_card, c.farmer_id, k.name as cluster, c.lot_id as green_lot, c.grade_id as grade, c.bought_on, c.bale_count, c.weight_kg, c.moisture_pct, c.quality_score
  from bale_cards c join farmers f on f.id = c.farmer_id join clusters k on k.id = f.cluster_id;
--> split
create or replace view ai_lot_links as select from_lot as green_lot, to_lot as processed_lot, kg from lot_links;
--> split
create or replace view ai_stage_losses as
  select lot_id as lot, seq as stage_number, stage, input_kg, output_kg, input_kg - output_kg as loss_kg, quality_score from processing_steps;
--> split
create or replace view ai_line_days as
  select a.day, l.name as line, b.blend_id, sum(a.msticks) as million_sticks, sum(a.leaf_kg) as leaf_kg, sum(a.waste_kg) as waste_kg, max(l.waste_limit_pct) as waste_limit_pct
  from production_actuals a join factory_lines l on l.id = a.line_id join blend_batches b on b.id = a.batch_id group by a.day, l.name, b.blend_id;
--> split
create or replace view ai_stops as
  select s.day, l.name as line, s.shift, s.machine, s.reason, s.category, s.minutes from machine_stops s join factory_lines l on l.id = s.line_id;
--> split
create or replace view ai_plan_actual as
  select p.day, l.name as line, s.name as sku, p.msticks as planned_million_sticks, coalesce(a.msticks, 0) as actual_million_sticks
  from production_plan p join factory_lines l on l.id = p.line_id join skus s on s.id = p.sku_id
    left join (select day, line_id, sku_id, sum(msticks) as msticks from production_actuals group by day, line_id, sku_id) a on a.day = p.day and a.line_id = p.line_id and a.sku_id = p.sku_id
  where p.day <= (select max(day) from production_actuals);
--> split
create or replace view ai_shipments as
  select h.month, h.market, s.name as sku, h.msticks as shipped_million_sticks, d.msticks as demand_million_sticks
  from shipments h join skus s on s.id = h.sku_id left join demand_plan d on d.month = h.month and d.market = h.market and d.sku_id = h.sku_id;
--> split
create or replace view ai_materials as
  select id as material_id, name as material, type, unit, stock, stock * usd_per_unit as stock_value_usd, lead_time_days, obsolete_on, change_reason from materials;
--> split
create or replace view ai_purchase_orders as
  select p.id as purchase_order, m.name as material, m.unit, p.qty, p.due_on, p.supplier from purchase_orders p join materials m on m.id = p.material_id;
