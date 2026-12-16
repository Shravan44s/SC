import { chromium } from "@playwright/test";
const [pages, widths, themes, mode, full] = process.argv.slice(2) as string[];
const out = "/private/tmp/claude-501/s/312616863837/scratchpad/shots";
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] });
for (const theme of themes!.split(",")) for (const w of widths!.split(",").map(Number)) {
  const h = w < 500 ? 800 : w < 900 ? 1024 : w < 1500 ? 860 : w < 2500 ? 1080 : 2160;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme as "light", hasTouch: w < 900, reducedMotion: "no-preference" });
  await ctx.request.post("http://127.0.0.1:3000/api/session", { data: { role: "executive" } });
  for (const name of pages!.split(",")) {
    const p = await ctx.newPage(); const errs: string[] = [];
    p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 260)); }); p.on("pageerror", (e) => errs.push("PE " + e.message.slice(0, 260)));
    await p.goto(`http://127.0.0.1:3000/${name === "home" ? "" : name}`, { waitUntil: "load" });
    await p.waitForSelector("main h1", { timeout: 40000 }).catch(() => errs.push("no h1"));
    await p.waitForTimeout(1200);
    if (mode === "2d") { const btn = p.getByRole("button", { name: "Show 2D view" }); if (await btn.count()) await btn.first().click(); await p.waitForTimeout(900); } else await p.waitForTimeout(2200);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.screenshot({ path: `${out}/${name}-${w}-${theme}-${mode}.png`, fullPage: full === "full" });
    console.log(name, w, theme, mode, "overflow", over, errs.length ? errs : "ok"); await p.close();
  }
  await ctx.close();
}
await b.close();
