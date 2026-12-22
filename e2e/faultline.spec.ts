import { expect, test, type Page } from "@playwright/test";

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
  await page.getByRole("button", { name: /Break something/ }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(/\/app\/incidents\/FL-/);
}

const resolved = (page: Page) => expect(page.getByRole("complementary", { name: "Incident facts" }).getByText("Resolved")).toBeVisible();

const ready: [string, string][] = [
  ["The innocent deploy", "Check coupon codes when adding to cart"],
  ["Two small things", "Set payments bankTimeoutMs"],
  ["One answer is not enough", "Check coupon codes when adding to cart"],
  ["The customer who gives orders", "Round order totals to whole cents"],
  ["Crash, restart, repeat", "Keep rendered product pages in memory"],
  ["Rush hour", "Set payments poolSize"],
];
for (const [title, cause] of ready) {
  test(`${title}: the cause is proven and the shop recovers, with no live AI call`, async ({ page }) => {
    const seen = watch(page);
    await breakIt(page, title);
    await resolved(page);
    await expect(page.getByRole("complementary", { name: "Incident facts" })).toContainText(cause);
    if (title.includes("orders")) await expect(page.getByText("A customer's order note tried to give orders").first()).toBeVisible();
    if (title === "One answer is not enough") await expect(page.getByText("The Lead saw these results and thought again").filter({ visible: true })).toBeVisible();
    expect(seen.liveCalls).toEqual([]);
    expect(seen.problems).toEqual([]);
  });
}

test("a database repair waits for a person, and the record is intact", async ({ page }) => {
  const seen = watch(page);
  await breakIt(page, "Everything got slow");
  await page.getByRole("button", { name: "Approve" }).first().click();
  await resolved(page);
  await page.getByRole("tab", { name: /Journal/ }).click();
  await page.getByRole("button", { name: "Check the record" }).first().click();
  await expect(page.getByText(/Intact\. \d+ rows checked/).first()).toBeVisible();
  expect(seen).toEqual({ problems: [], liveCalls: [] });
});

test("declining a repair changes nothing and says so", async ({ page }) => {
  await breakIt(page, "Everything got slow");
  await page.getByRole("button", { name: "Decline" }).first().click();
  await expect(page.getByRole("complementary", { name: "Incident facts" }).getByText("Needs a person").first()).toBeVisible();
});

test("the engine picks up where it stopped, even after a page reload", async ({ page }) => {
  const seen = watch(page);
  await breakIt(page, "The innocent deploy");
  await expect(page.getByText("Untouched").first()).toBeVisible();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByText("The engine was stopped.")).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).first().click();
  await page.waitForTimeout(1500);
  await page.reload();
  await resolved(page);
  expect(seen.problems).toEqual([]);
});

test("a visitor's own outage is still solved when the AI service refuses", async ({ page }) => {
  await page.route("**/api/agent", (r) => r.fulfill({ status: 429, json: { reason: "visitor_cap" } }));
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "The shop is healthy" })).toBeVisible();
  await page.getByRole("button", { name: /Break something/ }).click();
  await page.getByRole("tab", { name: "Build your own" }).click();
  await page.getByText("Memory leak", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Break/ }).last().click();
  await expect(page).toHaveURL(/\/app\/incidents\/FL-/);
  await resolved(page);
});

for (const path of ["/", "/app", "/app/incidents", "/app/memory", "/app/practice", "/app/how-it-works"]) {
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
