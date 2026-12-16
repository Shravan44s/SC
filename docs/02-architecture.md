# Architecture and design

## System view

```mermaid
flowchart LR
  subgraph Sources["Source systems (read only)"]
    K[Kinaxis Maestro]
    S[SAP]
    A[AMAX]
    G[Agri360]
    M[MES / OEE]
    L[Lab]
  end
  K --> KC[KinaxisReadOnlyClient]
  S & A & G & M & L --> AD[Source adapters]
  KC --> SY[Sync job]
  AD --> SY
  SY --> DB[(App database)]
  DB --> MOD[Modules 1 to 8]
  MOD --> API[API routes + withPermission]
  MOD --> AI[AI layer]
  AI --> API
  API --> UI[One drill-down view, 3D or 2D]
```

In the POC every source returns generated data. Nothing connects to a live system.

## How data moves

1. The sync job asks each source for its data, through `KinaxisReadOnlyClient` or an adapter.
2. It replaces the local copy in one database transaction, so a reader never sees half a refresh.
3. It writes one row to `kinaxis_sync_log` for every Kinaxis fetch, including failures.
4. Modules read only the local copy. No view or API route reaches a source system.

The job runs when the server starts, then every hour. Planners and executives can also start it under More, Data sources.

## Read-only Kinaxis design

| Layer | Control |
|---|---|
| Interface | Six fetch methods. No method accepts SQL, a URL or an HTTP verb. |
| HTTP | Only GET is sent. Any other verb throws before the network call. Redirects are refused. |
| SQL | Statements are constants in one file. Each must be a single SELECT and runs in a `READ ONLY` transaction. |
| Account | Live Postgres mode checks privileges first and refuses an account that can write, create roles or create databases. |
| Separation | Live mode refuses to start if the app database and the Kinaxis database are the same. |
| Transport security | TLS certificates are verified. There is no option to turn this off. |
| Audit | Every request is logged with operation, source, row count, duration and result. |
| Tests | `tests/unit/kinaxis-readonly.test.ts` covers each control and checks that no other file opens a Kinaxis connection. |

`KINAXIS_MODE` selects the transport: `fixture` (default), `postgres` or `http`. The `http` transport expects a read-only JSON extract and maps it through the same row schemas as the fixtures. Real field names must be confirmed when access exists.

No POST exception is configured. If Kinaxis requires a POST for a read-only query, add that one path to an allow-list, and record here why it cannot change data.

## Modules

| Module | Folder | Main output |
|---|---|---|
| 1 Demand Hub | `modules/demand` | Leaf needed by grade |
| 2 Integration Layer | `kinaxis`, `adapters`, `sync` | One local data model |
| 3 Genealogy Tracker | `modules/genealogy` | Trace forward and backward |
| 4 Quality, Waste and Safety Stock | `modules/journey`, `modules/demand` | Loss per stage, breaches |
| 5 Ageing and Disposition | `modules/ageing` | Risk score, recommended action |
| 6 Manufacturing Waste | `modules/factory` | Waste against plan, root cause |
| 7 Plan vs Execution | `modules/execution` | Gaps and their causes |
| 8 Materials and Stamps | `modules/materials` | Cover, shortages, obsolescence |

## Calculations

| Figure | Rule |
|---|---|
| Leaf needed | Blend demand × recipe share ÷ processing yield |
| Ageing risk | 0 to 100: time left in the window (60), use date after the window (20), moisture outside range (12), storage humidity (8). Red from 70, amber from 40. |
| Lot effect on waste | Waste rate of batches with the lot minus batches without it, × leaf used in those batches |
| Plan gap causes | Stop minutes × planned line rate, grouped by stop reason |
| Days of cover | Planned production days until stock reaches zero |
| Traceability | Leaf consumed from lots with a farm-level trail ÷ all leaf consumed |

## Access

| Permission | Executive | Planner | Leaf Manager | Factory Manager |
|---|---|---|---|---|
| Overview, network, sync status, assistant | ✓ | ✓ | ✓ | ✓ |
| Demand | ✓ | ✓ | ✓ | |
| Ageing | ✓ | ✓ | ✓ | |
| Genealogy, journey | ✓ | | ✓ | ✓ |
| Factory and RCA | ✓ | | | ✓ |
| Plan vs execution | ✓ | ✓ | | ✓ |
| Materials | ✓ | ✓ | | ✓ |
| Start a sync | ✓ | ✓ | | |

Sign-in in the POC is a role picker, not real authentication. It must be replaced with Entra ID before any real data is loaded.

## AI

Figures come from code. The model receives query results and writes sentences. Each number in its answer is checked against those results; if one does not match, the answer is discarded and a template is used. Text-to-SQL accepts one SELECT over approved views that the user's role can see, and runs read only with a row limit.

## One view

The app is a single page. The URL holds how far you have drilled in, so every state can be linked and the Back button works: `/?at=warehouse&view=ageing&item=LOT-12`. `src/lib/places.ts` defines the places, their views and the permission each view needs.

| Level | Shows | Modules |
|---|---|---|
| World | amCharts globe, 8 KPIs | All, as KPIs |
| Valley | The whole process, farms to markets, and what needs a decision | 4 |
| Farms | Clusters, farmers, leaf bought | 3, 1 |
| Threshing | Loss and quality at each stage | 4 |
| Leaf warehouse | Ageing windows and actions, cover for next quarter | 5, 1, 4 |
| Factory A | Waste and its cause, plan gap, materials. Outside view only | 6, 7, 8 |
| Markets | Shipments against demand | 7 |
| Trace | Any lot, blend or farmer as one left-to-right trail over the valley | 3 |

The factory interior is left to the existing Intelligent Factory application.

## 3D and 2D

One canvas stays mounted below the panels. It loads while the user looks at the globe, so entering the valley does not wait. Interiors mount only when opened. Frames are drawn on demand, repeated objects are instanced, and a governor lowers quality when frames are slow. Without WebGL, or by choice, the same places appear on an illustrated 2D map with the same drill-down. Geometry is procedural, so there are no model files to download.

Panels report the space they cover, and the camera centres its subject in the rest.
