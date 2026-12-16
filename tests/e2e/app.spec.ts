import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, path: string, role = "executive") {
  const res = await page.request.post("/api/session", { data: { role }, headers: { origin: new URL(test.info().project.use.baseURL!).origin } });
  expect(res.ok()).toBe(true);
  await page.goto(path);
}
const panel = (page: Page) => page.locator("#panel");
const watch = (page: Page) => { const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); return errors; };

test("demo scenario, from the world to the farms", async ({ page }) => {
  const errors = watch(page);
  await open(page, "/");
  await expect(panel(page)).toContainText("measures need action");
  await page.getByRole("button", { name: /See how Brazil runs/ }).click();
  await expect(panel(page)).toContainText("Line 2 waste is 2.1% against 1.5%");
  const stops = page.getByRole("navigation", { name: "Stops on the leaf journey" });

  await stops.getByRole("button", { name: /Ageing/ }).click();
  await page.getByRole("radio", { name: "Next quarter" }).click();
  await expect(panel(page)).toContainText("Blend X needs 100 MT. 110 MT is here, but 10 MT of it is off-grade.");
  await page.getByRole("radio", { name: "Ageing" }).click();
  await panel(page).getByRole("button", { name: /^LOT-12, 18 MT/ }).click();
  await expect(panel(page)).toContainText("Use first");
  await expect(page).toHaveURL(/item=LOT-12/);

  await stops.getByRole("button", { name: /Factory/ }).click();
  await expect(panel(page)).toContainText("LOT-17 explains 60%");
  await page.getByRole("radio", { name: "Plan gap" }).click();
  await expect(panel(page)).toContainText("Factory A made 92.0% of plan");
  await page.getByRole("radio", { name: "Materials" }).click();
  await expect(panel(page)).toContainText("Inner foil runs out in 10 production days");
  await page.getByRole("radio", { name: "Waste" }).click();
  await page.getByRole("button", { name: /Trace LOT-17/ }).click();
  const trace = page.getByRole("region", { name: "Trace" });
  await expect(trace).toContainText("1 processed lot, 5 green lots, 40 farmers, 1 cluster");
  await trace.getByRole("button", { name: "Blend X", exact: true }).click();
  await expect(trace).toContainText("4 processed lots, 16 green lots, 120 farmers, 3 clusters");
  await page.goBack();
  await expect(trace).toContainText("Where LOT-17 came from");
  expect(errors).toEqual([]);
});

test("moving between places makes no page load", async ({ page }) => {
  await open(page, "/?at=valley");
  await expect(panel(page)).toContainText("need a decision");
  await page.evaluate(() => { (window as { kept?: boolean }).kept = true; });
  for (const s of ["Farms", "Threshing", "Ageing", "Factory", "Markets"]) await page.getByRole("navigation", { name: "Stops on the leaf journey" }).getByRole("button", { name: new RegExp(`^${s}`) }).click();
  await expect(page).toHaveURL(/at=markets/);
  expect(await page.evaluate(() => (window as { kept?: boolean }).kept)).toBe(true);
});

const PLACES = ["/", "/?at=valley", "/?at=farms", "/?at=plant", "/?at=warehouse", "/?at=factory", "/?at=markets", "/?at=valley&trace=BX"];
for (const [w, h] of [[360, 740], [768, 1024], [1280, 800], [1920, 1080], [3840, 2160]] as const) for (const theme of ["light", "dark"] as const)
  test(`every place fits at ${w}px, ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watch(page);
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    for (const path of PLACES) {
      await open(page, path);
      await expect(page.locator("#panel, section[aria-label=Trace]").first()).toBeAttached();
      await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} scrolls sideways`).toBe(true);
    }
    expect(errors).toEqual([]);
  });

for (const theme of ["light", "dark"] as const) test(`no accessibility failures, ${theme}`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  for (const path of [...PLACES, "/?at=warehouse&view=cover", "/?at=factory&view=plan", "/?at=factory&view=materials"]) {
    await open(page, path);
    await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
    await page.waitForTimeout(400);
    const found = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations;
    expect(found.map((v) => `${path} ${v.id}: ${v.nodes[0]?.target} ${v.nodes[0]?.failureSummary}`)).toEqual([]);
  }
});

test("falls back to the 2D map without WebGL", async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith("webgl") ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest); } as never; });
  await open(page, "/?at=valley");
  await expect(page.getByText("This browser cannot show 3D")).toBeVisible();
  await page.getByRole("group", { name: /Map of the leaf supply chain/ }).getByRole("button", { name: /warehouse|ageing/i }).first().press("Enter");
  await expect(page).toHaveURL(/at=warehouse/);
});

test("a role sees only its own views", async ({ page }) => {
  await open(page, "/?at=factory&view=waste", "planner");
  await expect(page.getByRole("radio", { name: "Plan gap" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Waste" })).toHaveCount(0);
  expect((await page.request.get("/api/factory?days=30")).status()).toBe(403);
});

test("the assistant answers and opens the place", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: "Ask the assistant" }).click();
  await page.getByRole("button", { name: "Why is Line 2 waste high?" }).click();
  await expect(page.getByRole("log")).toContainText("LOT-17 explains 60%");
  await page.getByRole("link", { name: /Show me/ }).click();
  await expect(page).toHaveURL(/at=factory/);
});
