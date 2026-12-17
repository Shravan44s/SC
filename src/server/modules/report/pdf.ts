import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import type { ReportView } from "@/lib/contracts";
import { toMs } from "@/lib/dates";
import { day, dayYear, dec1, int, pct, usd } from "@/lib/format";

/* A4 in points. Colours are the light theme's, from globals.css. */
const W = 595.28, H = 841.89, M = 46, INNER = W - 2 * M, /** Line above the sources. */ FOOT = H - M - 22;
const hex = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
const INK = hex("151a23"), INK2 = hex("4a5261"), INK3 = hex("626b7b"), LINE = hex("dcdfe5"), TRACK = hex("eef0f3"), ACCENT = hex("2f55d4"), BAD = hex("c22f2f"), GOOD = hex("16794a"), TILE = hex("16291f"), GOLD = hex("e0ad66");
/** The app's mark, as in components/ui/leaf.tsx. */
const LEAF = "M20.5 3.5C11 3 4 8.5 4 16c0 1.3 0.2 2.5 0.6 3.6C6.8 14.5 10.500 11 16 8.5c-4.7 3.4 -7.9 7.2 -9.6 12 0.9 0.3 1.9 0.5 3 0.5 8 0 11.6 -7.5 11.1 -17.500Z";

/** The standard PDF fonts only know Western European letters (WinAnsi), and pdf-lib throws on any other. */
const EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
const SWAP: Record<string, string> = { "−": "-", "‐": "-", "‑": "-", "≤": "<=", "≥": ">=", "→": "to", "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "ı": "i", "İ": "I" };
const known = (c: string) => /^[\x20-\x7e\xa1-\xac\xae-\xff]$/.test(c) || EXTRA.includes(c);
/** Keeps what the font can draw, drops accents it lacks (ğ becomes g), and marks the rest with "?". */
export const safeText = (s: string) => [...s.normalize("NFC").replace(/\s+/gu, " ").replace(/\p{Cf}/gu, "")].map((c) => {
  if (known(c)) return c;
  const swap = SWAP[c] ?? c.normalize("NFD").replace(/\p{M}/gu, "");
  return swap && [...swap].every(known) ? swap : /^\p{M}$/u.test(c) ? "" : "?";
}).join("");

/** Cuts to one line, ending in an ellipsis when it does not fit. */
export function fit(text: string, font: PDFFont, size: number, width: number): string {
  const s = safeText(text);
  if (font.widthOfTextAtSize(s, size) <= width) return s;
  // No letter is narrower than a fifth of its size, so a very long text is not measured letter by letter from its end.
  let n = Math.min(s.length, Math.ceil(width / (size * 0.2)));
  while (n > 0 && font.widthOfTextAtSize(`${s.slice(0, n).trimEnd()}…`, size) > width) n--;
  return `${s.slice(0, n).trimEnd()}…`;
}
/** Wraps on words into at most `max` lines. A word wider than the line, or text past the last line, is cut with an ellipsis. */
export function wrap(text: string, font: PDFFont, size: number, width: number, max: number): string[] {
  const words = safeText(text).trim().split(" "), out: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!;
    if (!line || font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
    if (out.length === max - 1) return [...out, fit(`${line} ${words.slice(i).join(" ")}`, font, size, width)];
    out.push(fit(line, font, size, width)); line = words[i]!;
  }
  return line ? [...out, fit(line, font, size, width)] : out;
}

/** The report on exactly one A4 page. Every block has a fixed most-lines count, so a full week still ends above the sources. */
export async function drawReport(r: ReportView): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const asOf = new Date(toMs(r.asOf));
  doc.setTitle(safeText(`Weekly report, ${r.range}`), { showInWindowTitleBar: true }); doc.setSubject("Illustrative data, not BAT data"); doc.setAuthor("Leaf to Line"); doc.setCreator("Leaf to Line"); doc.setProducer("pdf-lib");
  doc.setLanguage("en-GB"); doc.setCreationDate(asOf); doc.setModificationDate(asOf);
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), page = doc.addPage([W, H]);
  // Measured once without drawing. A quiet week then gets more air between its blocks instead of an empty foot.
  const spare = FOOT - 18 - layout(r, page, regular, bold, 0, false);
  layout(r, page, regular, bold, Math.max(0, Math.min(7, spare / (8 + r.actions.length))), true);
  return doc.save();
}

/** Lays the page out, draws it when `ink` is set, and returns how far down the blocks reach. `air` is extra space between them. */
function layout(r: ReportView, page: PDFPage, regular: PDFFont, bold: PDFFont, air: number, ink: boolean): number {
  /** `y` runs down from the top of the page and marks the text baseline. */
  let y = M, end = M;
  type Style = { font?: PDFFont; size?: number; color?: RGB; width?: number; right?: boolean };
  const put = (text: string, x: number, at: number, { font = regular, size = 9, color = INK, width = INNER, right }: Style = {}) => {
    const s = fit(text, font, size, width);
    end = Math.max(end, at);
    if (ink) page.drawText(s, { x: right ? x - font.widthOfTextAtSize(s, size) : x, y: H - at, size, font, color });
    return font.widthOfTextAtSize(s, size);
  };
  const block = (text: string, x: number, at: number, max: number, lead: number, { font = regular, size = 9, color = INK2, width = INNER }: Style = {}) => {
    const lines = wrap(text, font, size, width, max);
    lines.forEach((s, i) => put(s, x, at + i * lead, { font, size, color, width }));
    return at + lines.length * lead;
  };
  const rule = (at: number, x = M, width = INNER) => { if (ink) page.drawLine({ start: { x, y: H - at }, end: { x: x + width, y: H - at }, thickness: 0.6, color: LINE }); };
  const bar = (x: number, at: number, width: number, height: number, color: RGB) => { if (ink) page.drawRectangle({ x, y: H - at - height, width, height, color }); };

  // Header.
  bar(0, 0, W, 5, ACCENT);
  bar(M, y, 26, 26, TILE);
  if (ink) page.drawSvgPath(LEAF, { x: M + 4.3, y: H - y - 4.5, scale: 0.72, color: GOLD });
  put("Weekly report", M + 36, y + 12, { font: bold, size: 18, width: 260 });
  put("Leaf to Line", M + 36, y + 25, { color: INK3, width: 260 });
  put(r.range, W - M, y + 11, { font: bold, size: 11, right: true, width: 200 });
  put(`For the ${r.roleLabel}`, W - M, y + 25, { color: INK3, right: true, width: 200 });
  y += 58 + 2 * air;

  // The week's main message.
  y = block(r.headline, M, y, 4, 19, { font: bold, size: 13.5, color: INK }) + 1 + air;

  // Figures.
  if (r.figures.length) {
    rule(y); const col = INNER / r.figures.length;
    r.figures.forEach((f, i) => {
      const x = M + i * col + (i ? 12 : 0), width = col - (i ? 20 : 12);
      if (i) bar(M + i * col, y + 12, 0.6, 52, LINE);
      put(f.label, x, y + 19, { color: INK2, width });
      put(f.display, x, y + 40, { font: bold, size: 18, color: f.bad ? BAD : INK, width });
      put(f.detail, x, y + 54, { size: 8, color: INK3, width });
      if (f.change) put(f.change, x, y + 65, { size: 8, color: INK3, width });
    });
    y += 76; rule(y); y += 28 + 2 * air;
  }
  const heading = (text: string, x: number, at: number, width = INNER) => put(text, x, at, { font: bold, size: 11.5, width });

  // What needs doing.
  if (r.actions.length) {
    heading("What needs doing", M, y, 300);
    put("Value", W - M - 78, y, { size: 8, color: INK3, right: true }); put("Act by", W - M, y, { size: 8, color: INK3, right: true });
    y += 8; rule(y); y += 16;
    r.actions.forEach((a, i) => {
      put(`${i + 1}`, M, y, { font: bold, size: 9.5, color: ACCENT, width: 14 });
      put(a.title, M + 18, y, { font: bold, size: 9.5, width: INNER - 178 });
      put(usd(a.valueUsd), W - M - 78, y, { font: bold, size: 9.5, right: true, width: 60 });
      put(a.due ? dayYear(a.due) : "Now", W - M, y, { color: INK2, right: true, width: 70 });
      y = block(a.step, M + 18, y + 12, 2, 11, { size: 8.5, width: INNER - 178 }) + 9 + air;
    });
    y += 14 + 2 * air;
  }

  // What happened this week, beside where leaf is lost. Either takes the full width when it is alone.
  const gap = 30, weekW = r.loss ? INNER * 0.56 : INNER, lossX = r.week || r.nextLot ? M + weekW + gap : M, lossW = W - M - lossX;
  if (r.week || r.nextLot) {
    heading("What happened this week", M, y, weekW); rule(y + 8, M, weekW);
    let at = y + 24;
    const x = { farmer: M + 42, kg: M + weekW - 96, moisture: M + weekW - 36, wet: M + weekW };
    for (const d of r.week?.deliveries ?? []) {
      put(day(d.day), M, at, { color: INK2, width: 38 });
      put(d.farmer, x.farmer, at, { width: x.kg - x.farmer - 54 }); put(d.cluster, x.farmer, at + 10, { size: 8, color: INK3, width: x.kg - x.farmer - 4 });
      put(`${int(d.kg)} kg`, x.kg, at, { right: true, width: 60 });
      put(`${dec1(d.moisturePct)}%`, x.moisture, at, { right: true, width: 40 });
      put(d.wet ? "Wet" : "Dry", x.wet, at, { font: bold, color: d.wet ? BAD : GOOD, right: true, width: 30 });
      at += 25;
    }
    if (r.week?.note) at = block(r.week.note, M, at, 2, 12, { width: weekW }) + 4;
    if (r.nextLot) block(r.nextLot, M, at + 2, 2, 12, { width: weekW });
  }
  if (r.loss) {
    heading("Where leaf is lost", lossX, y, lossW); rule(y + 8, lossX, lossW);
    let at = y + 24;
    const top = Math.max(...r.loss.stages.map((s) => s.lossPct), 0.1), barX = lossX + 72, barW = lossW - 72 - 36;
    for (const s of r.loss.stages) {
      put(s.name, lossX, at, { width: 68 });
      bar(barX, at - 6.5, barW, 6, TRACK); bar(barX, at - 6.5, Math.max(1.5, (barW * Math.max(0, s.lossPct)) / top), 6, ACCENT);
      put(pct(s.lossPct), W - M, at, { font: bold, right: true, width: 34 });
      at += 16;
    }
    if (r.loss.stages.some((s) => s.plannedLoss)) at = block(`Most of the ${r.loss.stages.filter((s) => s.plannedLoss).map((s) => s.name.toLowerCase()).join(" and ")} loss is expected.`, lossX, at + 2, 2, 11, { size: 8, color: INK3, width: lossW });
    block(r.loss.note, lossX, at + 2, 3, 11, { size: 8, color: INK3, width: lossW });
  }

  // Sources, always at the foot.
  const reached = end;
  rule(FOOT);
  put("Illustrative data, not BAT data", M, H - M - 9, { font: bold, size: 8, color: INK2 });
  block(sourceLine(r), M, H - M + 2, 2, 10, { size: 7.5, color: INK3 });
  return reached;
}
/** "SAP: lots and stock, goods movements. Lab: moisture samples." */
const sourceLine = (r: ReportView) => `Sources. ${[...new Set(r.sources.map((s) => s.system))].map((sys) => `${sys}: ${r.sources.filter((s) => s.system === sys).map((s) => s.detail).join(", ")}`).join(". ")}.`;
