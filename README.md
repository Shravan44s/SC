# Leaf to Line

A proof of concept that joins leaf, blend and factory data in one view you drill into: world, valley, site, lot. It covers demand, genealogy, leaf loss, ageing, factory waste, plan gaps and materials.

**All data is generated and illustrative. It is not BAT data, and nothing connects to a live system.**

**Factory is switched off for now.** Its code stays in place. To bring it back, put `NEXT_PUBLIC_DISABLED_STOPS=` (empty) in `.env.local` and restart. While it is off, product lanes on the globe start at the warehouse. Parts of the demo script that visit the factory, and the figures below for what reaches product, need it on.

## Run it

Needs Node 20.9 or later. No database install is needed.

```bash
npm install
npm run dev        # http://127.0.0.1:3000
```

The first start creates the local database and loads the data. Choose a role to sign in.

Optional settings go in `.env.local`. Copy the names from `.env.example`:

| Setting | Effect |
|---|---|
| `NEXT_PUBLIC_AMCHARTS_LICENSE`, `NEXT_PUBLIC_AMCHARTS_MAPS_LICENSE` | Remove the amCharts mark from the globe |
| `AZURE_OPENAI_*` | AI writes the explanations. Without it, templates do, and the app says so |
| `DATABASE_URL` | Use a Postgres server in place of the embedded database. Run `npm run db:setup` once |
| `KINAXIS_MODE` | `fixture` by default. Live modes need a SELECT-only account |

The embedded database allows one process at a time. Stop the server before `npm run db:reset`.

## Demo script

Sign in as **Executive**. About five minutes.

1. **World.** Eight measures, four need action. Choose Brazil on the globe.
2. **Valley.** The whole process from farm to market. The strip at the bottom narrows as leaf is lost: 78 kg of every 100 kg bought reaches product.
3. **Leaf warehouse, Next quarter.** Blend X needs 100 MT. 110 MT is here, but 10 MT is off-grade.
4. **Ageing, LOT-12.** 18 MT would be used after its window closes on 10 February. Used first, it is finished by 4 February.
5. **Factory A, Waste.** Line 2 wastes 2.1% against 1.5%. LOT-17, which is too wet, explains 60% of the excess.
6. **Trace LOT-17.** One cluster, 40 farmers. Switch to Blend X: 4 lots, 3 clusters, 120 farmers.
7. **Factory A, Plan gap and Materials.** Output is 92% of plan, mostly a drive belt on Line 3. Foil covers 10 production days.
8. **Ask.** "What should we sell?"

## Check it

```bash
npm run verify     # types, lint, unit tests, build
npm run test:e2e   # browser tests on the production build, needs Google Chrome
```

## Read more

- [Architecture, calculations and access](docs/02-architecture.md)
- [Review of the two reference projects](docs/01-reference-review.md)

Sign-in is a role picker for the demo. Replace it before loading real data.
