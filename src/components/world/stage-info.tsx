"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { JourneyStage, JourneyView, TrackStep, TrackView } from "@/lib/contracts";
import { dayYear, dec1, int, kg, pct, usd } from "@/lib/format";
import { THRESHING_LOSS_EXPECTED_PCT } from "@/lib/thresholds";

/** What happens to the leaf at each stage, and where its weight goes, for someone who has never seen it. */
const ABOUT: Record<JourneyStage["name"], { does: string; goes: string }> = {
  Buying: { does: "Farmers' bales are weighed, checked for moisture and graded, then grouped into a lot.", goes: "Dust, string and leaf rejected at reception." },
  Threshing: { does: "Leaf is softened with moisture, stripped from its stem, cleaned, dried and packed into cases.", goes: "Stems and sand. Most of this is meant to come out." },
  Storage: { does: "Packed cases rest in the warehouse while the leaf matures and its taste softens.", goes: "Moisture that dries out of the leaf." },
  Blending: { does: "Lots are mixed to the recipe, cut and conditioned for the making lines.", goes: "Dust and fine pieces. The recipe allows for it." },
  Manufacturing: { does: "Blended leaf is made into cigarettes and packed.", goes: "Leaf dropped or rejected on the making and packing lines." },
};
/** The tracking step that holds this stage's records. Blending has none of its own. */
const STEP: Record<JourneyStage["name"], TrackStep["stage"] | null> = { Buying: "Buying", Threshing: "Threshing", Storage: "Ageing", Blending: null, Manufacturing: "Line" };
/** Already said by the figures above the list. */
const SAID = new Set(["Loss", "Quality"]);

/** The loss against its yardstick: the expected yield for threshing, all lots together for the rest. */
function verdict(s: JourneyStage, all: JourneyStage | undefined) {
  if (s.name === "Threshing") return s.lossPct > THRESHING_LOSS_EXPECTED_PCT ? `${dec1(s.lossPct - THRESHING_LOSS_EXPECTED_PCT)} points more than the ${THRESHING_LOSS_EXPECTED_PCT}% expected` : `Within the ${THRESHING_LOSS_EXPECTED_PCT}% expected`;
  if (!all) return null;
  const d = s.lossPct - all.lossPct;
  return `${Math.abs(d) < 0.1 ? "About the same as" : `${dec1(Math.abs(d))} points ${d > 0 ? "more" : "less"} than`} all lots together (${pct(all.lossPct)})`;
}
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section><h3 className="text-xs font-semibold text-ink-2">{title}</h3><div className="mt-0.5 text-pretty">{children}</div></section>;

/** One stage of one lot explained: what happens, how the loss and quality compare, what is wrong, and the records behind it. */
export function StageInfo({ lot, stages, stage: s, onStage }: { lot: string; stages: JourneyStage[]; stage: JourneyStage; onStage: (s: JourneyStage) => void }) {
  const all = useApi<JourneyView>("/api/journey").data?.stages.find((x) => x.name === s.name);
  const track = useApi<TrackView>(`/api/track?id=${encodeURIComponent(lot)}`);
  // The last lot's answer stays up while the next one loads; its records must not be shown as this lot's.
  const step = (track.data?.id === lot ? track.data : undefined)?.steps.find((x) => x.stage === STEP[s.name] && x.reached), p = step?.problem;
  const i = stages.findIndex((x) => x.seq === s.seq), prev = stages[i - 1], next = stages[i + 1], change = prev ? s.quality - prev.quality : null;
  const facts = step?.facts.filter((f) => !SAID.has(f.label)) ?? [], about = ABOUT[s.name], against = verdict(s, all);
  return <div className="grid gap-3 text-sm">
    <Part title="What happens here">{about.does}</Part>
    <Part title={`Why ${kg(s.lossKg)} was lost`}>
      <p>{about.goes}</p>
      <p className="mt-1"><span className="font-semibold">{pct(s.lossPct)} of what went in.</span>{against && ` ${against}.`}</p>
      {!s.plannedLoss && <p className="mt-1 text-ink-2">The plan does not allow for this loss, so any leaf saved here is a gain.</p>}
    </Part>
    {p && <div className={step.status === "bad" ? "rounded-lg bg-bad-soft p-2.5" : "rounded-lg bg-warn-soft p-2.5"}>
      <p className="text-pretty font-semibold">{p.what}</p>
      {p.causes.length > 0 && <><p className="mt-2 text-xs font-semibold text-ink-2">Why</p><ul className="grid list-disc gap-1 pl-4">{p.causes.map((c) => <li key={c} className="text-pretty">{c}</li>)}</ul></>}
      {p.fixes.length > 0 && <><p className="mt-2 text-xs font-semibold text-ink-2">What to do</p><ol className="grid list-decimal gap-1 pl-4">{p.fixes.map((f) => <li key={f} className="text-pretty">{f}</li>)}</ol></>}
      {p.valueUsd !== null && <p className="mt-2"><span className="font-semibold">{usd(p.valueUsd)}</span> {p.valueLabel}</p>}
    </div>}
    <Part title="Leaf quality">
      <span className="font-semibold">{dec1(s.quality)} out of 100.</span>{change !== null && ` ${Math.abs(change) < 0.05 ? "No change" : `${change > 0 ? "Up" : "Down"} ${dec1(Math.abs(change))}`} since ${prev!.name.toLowerCase()}.`}{all && ` All lots together: ${dec1(all.quality)}.`}
    </Part>
    <Part title="Left so far">{int(s.remainingPer100)} kg of every 100 kg bought.</Part>
    {facts.length > 0 && <section><h3 className="text-xs font-semibold text-ink-2">Records for {lot}{step?.when && `, ${dayYear(step.when)}`}</h3>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">{facts.map((f) => <div key={f.label} className="contents"><dt className="text-ink-2">{f.label}</dt><dd>{f.value}</dd></div>)}</dl></section>}
    {track.error && <p role="alert" className="text-bad">{track.error.message}</p>}
    <nav aria-label="Stages of this lot" className="flex flex-wrap justify-between gap-2 border-t border-line pt-2">
      {prev ? <Button variant="link" size="sm" onClick={() => onStage(prev)}><ChevronLeft className="size-4" aria-hidden />{prev.name}</Button> : <span />}
      {next && <Button variant="link" size="sm" onClick={() => onStage(next)}>{next.name}<ChevronRight className="size-4" aria-hidden /></Button>}
    </nav>
  </div>;
}
