# Reference Review

What this platform takes from the two reference projects, and what it changes. Neither project was modified.

## How Omni-opal reads Kinaxis
| Topic | Finding |
|---|---|
| Access | Postgres through `pg`, schema `kinaxis_prod` in `DCC_Dev`. No Kinaxis API calls. |
| Entities | ADF, SFTP, Kinaxis import, automation-chain and SAP job runs; inbound and outbound reconciliation; ServiceNow incidents |
| Refresh | In-memory cache in hourly windows, warmed at server start, failed reads retried after 5 minutes (`src/lib/db/cache.ts`, `warm.ts`) |
| Reuse | Fixed SELECTs, pool timeouts, cache windows, `capturedAt` stamp, 502 on failure (`src/lib/db/kinaxis.ts`, `pools.ts`, `respond.ts`) |
| Fix | Read-only is a session setting whose failure is ignored; TLS certificates are not verified (a verified connection worked in my check); the cache is lost on restart |

## Intelligent Factory's visualization
**Works well:** detailed procedural plants and machines, fly-to camera with room limits, fade between exterior and interior, globe-to-plant entry, inspectors that isolate one machine, one store linking 3D and 2D, strict type and spacing tokens.

| Area | Today | This platform |
|---|---|---|
| Performance | Always renders; no adaptive quality, lazy scene loading or WebGL fallback | Render on demand, quality tiers, lazy scenes, 2D fallback |
| Repeated objects | Leaf racks mount each sag separately | One instanced mesh per object type, with LOD |
| Theme | Globe forced dark; colours hard-coded in many components | One token set drives UI, charts and 3D |
| Data in 3D | Some hotspot figures typed into components | Every figure comes from the API |
| Responsive | Desktop three-column shell | Layouts from 360 px to 4K |
| Accessibility | Canvas-first; reduced motion only on brand pages | Every scene paired with a keyboard-usable table |

| Reuse | Upgrade | Replace |
|---|---|---|
| Fly-to camera, scene fade, machine and bale shapes, leaf textures (`components/Brazil/Interiors/`) | Leaf warehouse, inspector layout, bloom and shadows | amCharts globe, with an R3F globe that shares lighting and theme |

From Omni-opal I also adapt `PerformanceGovernor.tsx`, `store/quality.ts`, `utils/dpr.ts`, `PostFX.tsx` and `CanvasHost.tsx`, which already solve adaptive quality and 4K rendering.

## Result of the live metadata check (2026-12-16)

One read-only transaction listed table names, column names and privileges. No table rows were read.

- `DCC_Dev` holds no demand, production, consumption or safety-stock tables. `kinaxis_prod` is an integration monitoring schema.
- The account used by Omni-opal can insert, update and delete on all 27 tables and views in `kinaxis_prod`, and can create roles and databases. It is not used by this platform.
- Live mode therefore needs two things: a SELECT-only account, and a source that actually holds the plans.
