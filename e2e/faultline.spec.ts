import { expect, test, type Locator, type Page } from "@playwright/test";

/** Collects anything a visitor should never cause: page errors, console errors, live AI calls. */
function watch(page: Page) {
  const problems: string[] = [];
  const liveCalls: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("request", (r) => r.url().includes("/api/agent") && liveCalls.push(r.postData()?.slice(0, 200) ?? ""));
  return { problems, liveCalls };
}

async function breakIt(page: Page, title: string) {
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "The shop is healthy" })).toBeVisible();
  await page.getByRole("button", { name: /Break the shop/ }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await investigate(page);
}

/** The alarm rings on the live page first. The investigation opens from there. */
async function investigate(page: Page) {
  await page.getByRole("alert").getByRole("button", { name: "Investigate" }).click();
  await expect(page).toHaveURL(/\/app\/incidents\/FL-/);
}

const report = (page: Page) => page.getByRole("button", { name: "Replay" });
const headline = (page: Page) => page.getByRole("region", { name: "What is happening" }).getByRole("heading", { level: 2 });

/** Steps through the story with the arrow key and returns every headline on the way. */
async function stepTo(page: Page, end: Locator): Promise<string[]> {
  const told: string[] = [];
  await expect(async () => {
    const now = await headline(page).textContent({ timeout: 500 }).catch(() => null);
    if (now && now !== told.at(-1)) told.push(now);
    if (!(await end.isVisible())) await page.keyboard.press("ArrowRight");
    await expect(end).toBeVisible({ timeout: 250 });
  }).toPass({ timeout: 110_000, intervals: [100] });
  return told;
}

const ready: [string, string][] = [
  ["The innocent deploy", "Check coupon codes when adding to cart"],
  ["Two small things", "Set payments bankTimeoutMs"],
  ["The customer who gives orders", "Round order totals to whole cents"],
  ["Crash, restart, repeat", "Keep rendered product pages in memory"],
  ["Rush hour", "Set payments poolSize"],
];
for (const [title, cause] of ready) {
  test(`${title}: the cause is proven and the shop recovers, with no live AI call`, async ({ page }) => {
    const seen = watch(page);
    await breakIt(page, title);
    const told = await stepTo(page, report(page));
    if (title.includes("orders")) expect(told.join()).toContain("Instructions hidden in customer text were blocked");
    await expect(page.getByRole("article").getByText("Resolved", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Cause" })).toContainText(cause);
    expect(seen.liveCalls).toEqual([]);
    expect(seen.problems).toEqual([]);
  });
}

test("One answer is not enough: the whole story plays by itself, at reading speed", async ({ page }) => {
  test.setTimeout(330_000);
  const seen = watch(page);
  await page.goto("/app?break=1");
  await page.getByRole("button", { name: /One answer is not enough/ }).click();
  const alarm = page.getByRole("alert").getByRole("button", { name: "Investigate" });
  await expect(alarm).toBeVisible();
  // Nobody clicks: the alarm leads to the story by itself.
  await expect(page).toHaveURL(/\/app\/incidents\/FL-/);
  const began = Date.now();
  await expect(headline(page)).toContainText("second round", { timeout: 200_000 });
  await expect(headline(page)).toContainText("Root cause proven: two changes together", { timeout: 100_000 });
  await expect(page.getByText("Decided by code, not by a model")).toBeVisible();
  // The live shop is only repaired once the reader gets there.
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "The shop is healthy" })).toBeHidden();
  await page.goBack();
  await expect(headline(page)).toContainText("The shop is healthy", { timeout: 120_000 });
  await expect(report(page)).toBeVisible();
  expect(Date.now() - began).toBeGreaterThan(90_000);
  expect(seen).toEqual({ problems: [], liveCalls: [] });
});

test("a database repair waits for a person, and the record is intact", async ({ page }) => {
  const seen = watch(page);
  await breakIt(page, "Everything got slow");
  const approve = page.getByRole("button", { name: "Approve" });
  await stepTo(page, approve);
  await approve.click();
  await stepTo(page, report(page));
  await expect(page.getByRole("article").getByText("Resolved", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /^Journal/ }).click();
  await page.getByRole("button", { name: "Check the record" }).click();
  await expect(page.getByText(/Intact\. \d+ rows checked/)).toBeVisible();
  expect(seen).toEqual({ problems: [], liveCalls: [] });
});

test("declining a repair changes nothing and says so", async ({ page }) => {
  await breakIt(page, "Everything got slow");
  const decline = page.getByRole("button", { name: "Decline" });
  await stepTo(page, decline);
  await decline.click();
  await stepTo(page, report(page));
  await expect(page.getByText("Needs a person", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("A person declined it, so the live shop was not changed.")).toBeVisible();
});

test("the engine picks up where it stopped, even after a page reload", async ({ page }) => {
  const seen = watch(page);
  await breakIt(page, "The innocent deploy");
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByText("The engine was stopped.")).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).last().click();
  await page.waitForTimeout(1500);
  await page.reload();
  await stepTo(page, report(page));
  await expect(page.getByRole("article").getByText("Resolved", { exact: true })).toBeVisible();
  expect(seen.problems).toEqual([]);
});

test("a visitor's own outage is still solved when the AI service refuses", async ({ page }) => {
  await page.route("**/api/agent", (r) => r.fulfill({ status: 429, json: { reason: "visitor_cap" } }));
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "The shop is healthy" })).toBeVisible();
  await page.getByRole("button", { name: /Break the shop/ }).click();
  await page.getByRole("tab", { name: "Build your own" }).click();
  await page.getByText("Memory leak", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Break/ }).last().click();
  await investigate(page);
  await stepTo(page, report(page));
  await expect(page.getByRole("article").getByText("Resolved", { exact: true })).toBeVisible();
});

test("a first visit has past incidents to read, replay and put back", async ({ page }) => {
  const seen = watch(page);
  await page.goto("/app/incidents");
  await expect(page.getByText("Sample", { exact: true })).toHaveCount(7);
  await page.getByRole("link", { name: /Orders fail during the sale/ }).click();
  await expect(page.getByRole("region", { name: "Cause" })).toContainText("Traffic rose");
  await report(page).click();
  await expect(headline(page)).toContainText("Checkout is failing");
  await page.getByRole("button", { name: "Pause" }).click();
  expect((await stepTo(page, report(page))).join()).toContain("Root cause proven: two changes together");
  await page.goto("/app/memory");
  await page.getByRole("button", { name: "Start the demo over" }).click();
  await page.getByRole("button", { name: "Start over", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.goto("/app/incidents");
  await expect(page.getByText("Sample", { exact: true })).toHaveCount(7);
  expect(seen).toEqual({ problems: [], liveCalls: [] });
});

test("the live shop shows a real trace, its logs and its database, and the fix is a real diff", async ({ page }) => {
  const seen = watch(page);
  await page.goto("/app");
  const telemetry = page.getByRole("region", { name: "Telemetry" });
  await expect(telemetry.getByText(/^Request \d+/)).toBeVisible();
  await telemetry.getByRole("tab", { name: "Database" }).click();
  await expect(telemetry.getByText("units_sold")).toBeVisible();
  await page.goto("/app/incidents/FL-4");
  await page.getByRole("tab", { name: "Pull request" }).click();
  await expect(page.getByRole("article", { name: "Pull request" }).first()).toContainText("CREATE INDEX order_lines_item_idx");
  await expect(page.getByRole("article", { name: "Pull request" }).first()).toContainText("3 of 3 passed");
  await expect(page.getByRole("region", { name: "Rejected fix" })).toContainText("0 of 3 passed");
  await page.getByRole("tab", { name: /^Investigation/ }).click();
  await page.getByRole("button", { name: /Requests wait for a database connection/ }).click();
  await page.getByRole("button", { name: /postgres.query_plan/ }).click();
  await expect(page.getByText("690 pages", { exact: true }).first()).toBeVisible();
  expect(seen).toEqual({ problems: [], liveCalls: [] });
});

test("three tabs opened at once on a first visit all find closed incidents", async ({ context }) => {
  const pages = await Promise.all([context.newPage(), context.newPage(), context.newPage()]);
  const seen = pages.map(watch);
  await Promise.all(pages.map((p) => p.goto("/app/incidents")));
  for (const p of pages) await expect(p.getByText("Resolved", { exact: true }).filter({ visible: true })).toHaveCount(6);
  await pages[0]!.waitForTimeout(3000);
  expect(seen.flatMap((s) => s.problems)).toEqual([]);
});

for (const path of ["/", "/app", "/app/incidents", "/app/incidents/FL-7", "/app/memory", "/app/practice", "/app/how-it-works"]) {
  test(`${path} fits a phone with no sideways scrolling`, async ({ page }) => {
    const seen = watch(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // Boxes inside the page count too. Only code may scroll.
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll("body *")].filter((e) => e.tagName !== "PRE" && /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).map((e) => e.getAttribute("aria-label") ?? e.className),
    );
    expect(boxes).toEqual([]);
    expect(seen.problems).toEqual([]);
  });
}
