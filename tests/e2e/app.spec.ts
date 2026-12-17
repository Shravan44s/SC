import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { stopOn } from "../../src/lib/features";

/** Follows the same switch as the build under test, so factory and markets steps run only when those stops are on. */
const FACTORY = stopOn("factory"), MARKETS = stopOn("markets");

async function open(page: Page, path: string, role = "executive") {
  const res = await page.request.post("/api/session", { data: { role }, headers: { origin: new URL(test.info().project.use.baseURL!).origin } });
  expect(res.ok()).toBe(true);
  await page.goto(path);
}
/** The figures panel starts folded away on wide screens. On phones it is always there, and a trace takes its place. */
async function unfold(page: Page) {
  await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0, { timeout: 20_000 });
  const show = page.getByRole("button", { name: "Show the side panel" });
  if (await show.count()) await show.click();
}
/** The weekly report is a page of its own, outside the 3D view. */
const ready = async (page: Page, path: string) => { if (path === "/report") await expect(page.getByRole("heading", { name: "What needs doing" })).toBeVisible({ timeout: 20_000 }); else await unfold(page); };
const panel = (page: Page) => page.locator("#panel");
const watch = (page: Page) => { const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); return errors; };

test("demo scenario, from the world to the farms", async ({ page }) => {
  const errors = watch(page);
  await open(page, "/");
  await unfold(page);
  await expect(panel(page)).toContainText("measures need action");
  await page.getByRole("button", { name: /See how Brazil runs/ }).click();
  if (FACTORY) await expect(panel(page)).toContainText("Line 2 waste is 2.1% against 1.5%");
  const stops = page.getByRole("navigation", { name: "Stops on the leaf journey" });

  await stops.getByRole("button", { name: /Ageing/ }).click();
  await page.getByRole("radio", { name: "Next quarter" }).click();
  await expect(panel(page)).toContainText("Blend X needs 100 MT. 110 MT is here, but 10 MT of it is off-grade.");
  await page.getByRole("radio", { name: "Ageing" }).click();
  await panel(page).getByRole("button", { name: /^LOT-12, 18 MT/ }).click();
  await expect(panel(page)).toContainText("Use first");
  await expect(page).toHaveURL(/(item|sub)=LOT-12/);

  if (!FACTORY) { expect(errors).toEqual([]); return; }
  await stops.getByRole("button", { name: /Factory/ }).click();
  await expect(panel(page)).toContainText("LOT-17 explains 60%");
  await page.getByRole("radio", { name: "Plan gap" }).click();
  await expect(panel(page)).toContainText("Factory A made 92.0% of plan");
  await page.getByRole("radio", { name: "Materials" }).click();
  await expect(panel(page)).toContainText("Inner foil runs out in 10 production days");
  await page.getByRole("radio", { name: "Waste" }).click();
  await page.getByRole("button", { name: /Trace LOT-17/ }).click();
  const trace = page.getByRole("region", { name: "Trace" });
  await expect(trace).toContainText("40 farmers grew the leaf in LOT-17.");
  await trace.getByRole("button", { name: /^Blend X/ }).click();
  await expect(trace).toContainText("120 farmers grew the leaf. We bought it in 16 lots, threshed it into 4 lots and mixed those into Blend X.");
  await page.goBack();
  await expect(trace).toContainText("Where LOT-17 came from");
  expect(errors).toEqual([]);
});

test("moving between places makes no page load", async ({ page }) => {
  await open(page, "/?at=valley");
  await unfold(page);
  await expect(panel(page)).toContainText("need a decision");
  await page.evaluate(() => { (window as { kept?: boolean }).kept = true; });
  for (const s of ["Farms", "Threshing", ...(FACTORY ? ["Factory"] : []), ...(MARKETS ? ["Markets"] : []), "Ageing"]) await page.getByRole("navigation", { name: "Stops on the leaf journey" }).getByRole("button", { name: new RegExp(`^${s}`) }).click();
  await expect(page).toHaveURL(/at=warehouse/);
  expect(await page.evaluate(() => (window as { kept?: boolean }).kept)).toBe(true);
});

const PLACES = ["/", "/?at=valley", "/?at=farms", "/?at=plant", "/?at=warehouse", ...(FACTORY ? ["/?at=factory"] : []), ...(MARKETS ? ["/?at=markets"] : []), "/?at=valley&trace=BX", "/report"];
for (const [w, h] of [[360, 740], [768, 1024], [1280, 800], [1920, 1080], [3840, 2160]] as const) for (const theme of ["light", "dark"] as const)
  test(`every place fits at ${w}px, ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watch(page);
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    for (const path of PLACES) {
      await open(page, path);
      await ready(page, path);
      if (path !== "/report") await expect(page.locator("#panel, section[aria-label=Trace]").first()).toBeAttached();
      await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} scrolls sideways`).toBe(true);
    }
    expect(errors).toEqual([]);
  });

for (const theme of ["light", "dark"] as const) test(`no accessibility failures, ${theme}`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  for (const path of [...PLACES, "/?at=warehouse&view=cover", ...(FACTORY ? ["/?at=factory&view=plan", "/?at=factory&view=materials"] : [])]) {
    await open(page, path);
    const look = async () => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations;
    await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0, { timeout: 20_000 });
    const folded = path === "/" ? await look() : [];
    await ready(page, path);
    await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
    await page.waitForTimeout(400);
    const found = [...folded, ...(await look())];
    expect(found.map((v) => `${path} ${v.id}: ${v.nodes[0]?.target} ${v.nodes[0]?.failureSummary}`)).toEqual([]);
  }
});

test("without WebGL it says so, and the figures stay", async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith("webgl") ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest); } as never; });
  await open(page, "/?at=valley");
  await expect(page.getByText("This browser cannot show 3D")).toBeVisible();
  await unfold(page);
  await expect(panel(page)).toContainText("need a decision");
});

test("a role sees only its own views", async ({ page }) => {
  test.skip(!FACTORY, "factory is switched off");
  await open(page, "/?at=factory&view=waste", "planner");
  await expect(page.getByRole("radio", { name: "Plan gap" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Waste" })).toHaveCount(0);
  expect((await page.request.get("/api/factory?days=30")).status()).toBe(403);
});

test("the assistant answers and opens the place", async ({ page }) => {
  test.skip(!FACTORY, "factory is switched off");
  await open(page, "/");
  await page.getByRole("button", { name: "Ask the assistant" }).click();
  await page.getByRole("button", { name: "Why is Line 2 waste high?" }).click();
  await expect(page.getByRole("log")).toContainText("LOT-17 explains 60%");
  await page.getByRole("link", { name: /Show me/ }).click();
  await expect(page).toHaveURL(/at=factory/);
});

/* Drilling inside a stop: a label opens the thing it names, and a click on nothing stays put. */
const sceneLabel = (page: Page, text: string) => page.locator("canvas + div, canvas ~ div").filter({ hasText: text }).filter({ visible: true }).first();
for (const [stop, steps] of [
  ["warehouse", [["B-1", /item=B-1$/], ["LOT-12", /sub=LOT-12$/]]],
  ["factory", [["Line 2", /item=L2$/], ["Maker 2", /sub=Maker(\+|%20)2$/], ["14 Dec", /sub=Maker(\+|%20)2(\/|%2F)B-261214-L2$/]]],
  ["markets", [["Brazil South", /item=MK-S$/], ["Aurora Blue", /sub=X2$/]]],
] as const) test(`labels drill in at ${stop}, empty space does not drill out`, async ({ page }) => {
  test.skip(!stopOn(stop), `${stop} is switched off`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, `/?at=${stop}`);
  for (const [label, url] of steps) {
    await sceneLabel(page, label).click();
    await expect(page).toHaveURL(url);
    await page.mouse.click(60, 650);
    await expect(page).toHaveURL(url);
  }
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(steps.at(-1)![1]);
});

/* The models themselves are targets too, not just their labels, all the way down and without a script error. */
for (const [stop, role, start, steps] of [
  ["factory", "factory", "/?at=factory", [["Line 2", 85, /item=L2$/], ["Maker 2", 120, /sub=Maker(\+|%20)2$/]]],
  ["warehouse", "executive", "/?at=warehouse&item=B-1", [["LOT-12", 90, /sub=LOT-12$/], ["Use first", 100, /case-\d+$/]]],
] as const) test(`clicking the model itself drills in at ${stop}`, async ({ page }) => {
  test.skip(!stopOn(stop), `${stop} is switched off`);
  const errors = watch(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, start, role);
  for (const [label, below, url] of steps) {
    await page.waitForTimeout(3500); // the camera and the models have to land first
    const box = (await sceneLabel(page, label).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + below);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + below);
    await expect(page).toHaveURL(url);
  }
  expect(errors).toEqual([]);
});

test("a lot's stage explains its loss and steps to the next stage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=plant&item=LOT-33&sub=buying");
  const card = page.getByRole("region", { name: "About this step" });
  for (const t of ["What happens here", /^Why .* kg was lost$/, "Leaf quality", /^Records for LOT-33/]) await expect(card.getByText(t)).toBeVisible();
  await card.getByRole("button", { name: "Threshing" }).click();
  await expect(page).toHaveURL(/sub=threshing/);
  await expect(card.getByText("What to do")).toBeVisible();
  await expect(page.getByRole("button", { name: /Process inside/ })).toHaveCount(0);
});

test("the farms view explains the flow at every level, down to one delivery's journey", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=farms");
  const card = page.getByRole("region", { name: "About this step" });
  for (const t of ["Grown", "Cured", "Bought", "Put into lots"]) await expect(card.getByText(t, { exact: true })).toBeVisible();
  await card.getByRole("button", { name: /^Cluster 1/ }).click();
  await expect(page).toHaveURL(/item=C1/);
  await expect(card.getByText("Supplier score")).toBeVisible();
  await card.getByRole("button", { name: /MT/ }).first().click();
  await expect(card.getByText("All deliveries")).toBeVisible();
  await card.getByRole("button", { name: /BC-/ }).first().click();
  await expect(card.getByText("The journey of this leaf")).toBeVisible();
  await card.getByRole("link", { name: "Open in the threshing plant" }).click();
  await expect(page).toHaveURL(/at=plant/);
});

test("a stop the role cannot open says so", async ({ page }) => {
  await open(page, "/?at=warehouse", "factory");
  await expect(page.getByText("Sign in as Executive, Planner or Leaf Manager to drill in here.")).toBeVisible();
  await expect(page.getByText("Click an aisle to walk along it")).toHaveCount(0);
  await page.getByRole("button", { name: "Switch role" }).click();
  await expect(page).toHaveURL(/\/signin$/);
});

test("the factory is gone while switched off, markets stay", async ({ page }) => {
  test.skip(FACTORY || !MARKETS, "needs factory off and markets on");
  await open(page, "/?at=factory&item=L2");
  await unfold(page);
  await expect(page.getByRole("button", { name: /See how Brazil runs/ })).toBeVisible();
  await page.goto("/?at=valley");
  await expect(page.getByRole("navigation", { name: "Stops on the leaf journey" }).getByRole("button")).toHaveText([/Farms/, /Threshing/, /Ageing/, /Markets/]);
  expect((await page.request.get("/api/shipments?days=30")).status()).toBe(200);
  for (const api of ["/api/factory?days=30", "/api/execution", "/api/materials"]) expect((await page.request.get(api)).status(), api).toBe(403);
  await page.goto("/signin");
  await expect(page.getByText("Leaf Manager")).toBeVisible();
  await expect(page.getByText("Factory Manager")).toHaveCount(0);
});

test("the journey ends at the warehouse while factory and markets are off", async ({ page }) => {
  test.skip(FACTORY || MARKETS, "needs both off");
  await open(page, "/?at=markets&item=MK-S");
  await unfold(page);
  await expect(page.getByRole("button", { name: /See how Brazil runs/ })).toBeVisible();
  await page.goto("/?at=valley");
  await expect(page.getByRole("navigation", { name: "Stops on the leaf journey" }).getByRole("button")).toHaveText([/Farms/, /Threshing/, /Ageing/]);
  expect((await page.request.get("/api/shipments?days=30")).status()).toBe(403);
});

test("the close button leaves a drill-down for the valley", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=warehouse&item=B-1&sub=LOT-12");
  await page.getByRole("button", { name: "Close and go back to the whole valley" }).click();
  await expect(page).toHaveURL(/\/\?at=valley$/);
});

test("the Track button is on every screen; one search and Enter goes to the problem, with what to do about it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=valley");
  await page.getByRole("button", { name: "Track", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Find a bale, farmer or lot to track" });
  await search.fill("LOT-12");
  await search.press("Enter");
  await expect(page).toHaveURL(/at=warehouse.*sub=LOT-12/);
  const bar = page.getByRole("region", { name: "Tracking LOT-12" });
  await expect(bar).toContainText("What to do");
  await bar.getByRole("button", { name: /^Threshing/ }).click();
  await expect(page).toHaveURL(/at=plant&item=LOT-12/);
  for (const path of ["/", "/?at=farms", "/?at=plant", "/?at=warehouse"]) { await page.goto(path); await expect(page.getByRole("button", { name: "Track", exact: true })).toBeVisible(); }
});

test("the side panel starts folded and opens on request, and dragging the scene moves it without picking anything", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=warehouse");
  const title = panel(page).getByRole("heading", { name: "Leaf warehouse" });
  await expect(page.getByRole("button", { name: "Show the side panel" })).toBeVisible();
  await expect(title).toHaveCount(0);
  await unfold(page);
  await expect(title).toBeVisible();
  await page.getByRole("button", { name: "Hide the side panel" }).click();
  await expect(title).toHaveCount(0);
  await page.waitForTimeout(3000);
  const box = (await sceneLabel(page, "B-1").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 40, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, -300);
  await expect(page).toHaveURL(/\/\?at=warehouse$/);
  await page.getByRole("button", { name: "Reset the view" }).click();
});

test("the bell counts what is new, says what to do and goes to the leaf", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=valley");
  const bell = page.getByRole("button", { name: /^Alerts, \d+ new$/ });
  await expect(bell).toBeVisible();
  const n = Number(/\d+/.exec((await bell.getAttribute("aria-label"))!)![0]);
  await bell.click();
  const sheet = page.getByRole("dialog", { name: "Alerts" });
  await expect(sheet.getByRole("listitem").filter({ hasText: "What to do:" })).toHaveCount(n);
  await expect(sheet.getByRole("button", { name: /^Show me: .*LOT-12/ })).toBeVisible();
  await expect(sheet.getByRole("listitem").filter({ hasText: /\bwet\b/ }).first()).toBeVisible();
  await sheet.getByRole("button", { name: /^Show me: .*LOT-12/ }).click();
  await expect(page).toHaveURL(/at=warehouse.*LOT-12/);
  await expect(page.getByRole("button", { name: "Alerts", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Alerts", exact: true })).toBeVisible();
});

test("Compare seasons opens from More, switches measure and opens a farmer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=valley");
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Compare seasons" }).click();
  const sheet = page.getByRole("dialog", { name: "Compare seasons" });
  await expect(sheet.getByText(/last season$/).first()).toBeVisible();
  const clusters = sheet.getByRole("list", { name: "Clusters" });
  await expect(clusters.getByRole("button")).toHaveCount(3);
  await sheet.getByRole("radio", { name: "Grade" }).click();
  await expect(sheet.getByText("Higher is better")).toBeVisible();
  await sheet.getByRole("radio", { name: "Weight" }).click();
  await expect(sheet.getByText(/MT planned$/)).toBeVisible();
  await clusters.getByRole("button", { name: /^Cluster 1/ }).click();
  await expect(sheet.getByRole("heading", { name: "Farmers in Cluster 1" })).toBeVisible();
  const row = sheet.getByRole("button", { name: /this season.*Show me$/ }).first(), name = (await row.getAttribute("aria-label"))!.split(",")[0]!;
  await row.click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/at=farms&item=C1&sub=/);
  await expect(page.getByRole("heading", { name }).first()).toBeVisible();
});

test("the weekly report downloads as a PDF, and only for someone signed in", async ({ page }) => {
  await open(page, "/?at=valley");
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Weekly report" }).click();
  await expect(page).toHaveURL(/\/report$/);
  await ready(page, "/report");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect((await saved).suggestedFilename()).toBe("leaf-to-line-weekly-2026-12-16.pdf");
  const pdf = await page.request.get("/api/report/pdf");
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  await page.context().clearCookies();
  expect((await page.request.get("/api/report/pdf")).status()).toBe(401);
  await page.goto("/report");
  await expect(page).toHaveURL(/\/signin$/);
});

/** Opens a sheet from the bar, or from the More menu where a phone keeps it. */
async function openSheet(page: Page, name: "Track" | "Action board" | "Ask the assistant") {
  const button = page.getByRole("button", { name, exact: true });
  if (await button.isVisible()) return button.click();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: name === "Ask the assistant" ? "Ask" : "Actions", exact: true }).click();
}
for (const [w, h] of [[1440, 900], [390, 844]] as const) test(`side sheets float clear of every edge at ${w}px`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: w, height: h });
  await open(page, "/?at=valley");
  await expect(page.getByRole("button", { name: "Track", exact: true })).toBeVisible();
  for (const name of ["Track", "Action board", "Ask the assistant"] as const) {
    await openSheet(page, name);
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(500);
    const b = (await sheet.boundingBox())!, right = w - b.x - b.width, bottom = h - b.y - b.height;
    expect(b.x, name).toBeGreaterThan(0);
    expect(b.y, name).toBeGreaterThan(0);
    expect(Math.abs(right - bottom), name).toBeLessThan(1);
    expect(right, name).toBeGreaterThan(4);
    if (w >= 768) expect(Math.abs(b.y - bottom), name).toBeLessThan(1);
    else expect(Math.abs(b.x - right), name).toBeLessThan(1);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  }
});

test("the lot dropdown works from the keyboard and goes back to all lots", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/?at=plant");
  await unfold(page);
  const lot = panel(page).getByRole("combobox", { name: "Lot" });
  await expect(lot).toContainText("All lots");
  await lot.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(page.getByRole("option", { name: "All lots" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: /LOT-/ }).first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(lot).toContainText(/LOT-\d+/);
  await expect(page).toHaveURL(/item=LOT-\d+/);
  await lot.click();
  await page.getByRole("option", { name: "All lots" }).click();
  await expect(lot).toContainText("All lots");
  await expect(page).not.toHaveURL(/item=/);
});

for (const [w, h] of [[1440, 900], [1000, 650], [390, 844]] as const) test(`the top bar sits on one line at ${w}px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await open(page, "/?at=farms&item=C1");
  const bar = page.getByRole("banner");
  await expect(bar.getByRole("button", { name: /^Alerts, / })).toBeVisible();
  const at = await bar.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return { mid: b.top + b.height / 2, left: b.left, right: b.right, items: [...el.querySelectorAll("button")].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ mid: r.top + r.height / 2, left: r.left, right: r.right })) };
  });
  expect(at.items.length).toBeGreaterThan(3);
  at.items.forEach((i, n) => {
    expect(Math.abs(i.mid - at.mid), `item ${n} is off the line`).toBeLessThan(1);
    expect(i.left).toBeGreaterThanOrEqual(at.left);
    expect(i.right).toBeLessThanOrEqual(at.right);
    if (n) expect(i.left, `item ${n} overlaps the one before`).toBeGreaterThanOrEqual(at.items[n - 1]!.right - 0.5);
  });
});
