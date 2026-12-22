import type { Repair } from "@/core/types";
import type { Story } from "./script";

const LEAK_REPAIR: Repair = {
  id: "r1",
  title: "Roll back the receipt lookup in Payments",
  why: "It removes the proven cause and nothing else. The shop ran on the previous version for the whole healthy period.",
  actions: [{ t: "rollback", changeId: "c1" }],
  risk: "high",
  riskReason: "It changes the service that charges cards. That always needs a person.",
  gradual: true,
  undo: "Deploy the receipt lookup again. No data is touched, so nothing is lost.",
};

export const LEAK: Story = {
  title: "Checkout is failing",
  scenarioId: "innocent-banner",
  detectedAt: 56_000,
  tapeEnd: 62_000,
  breaksAt: 47_000,
  fingerprint: { route: "checkout", kind: "errors", error: "POOL_TIMEOUT", errorRate: 0.41, p95: 2140 },
  changes: [
    {
      id: "c1",
      at: 18_000,
      op: { t: "deploy", service: "payments", commit: "4e1b7c2" },
      title: "Look up past receipts at checkout",
      service: "payments",
      origin: "ours",
      diff: "  const db = await pool.connect();\n  const past = await db.query(RECEIPTS, [shopper]);\n+ if (past.rows.length === 0) return null;\n  db.release();\n  return past.rows[0];",
    },
    {
      id: "c2",
      at: 34_000,
      op: { t: "setting", service: "cart", key: "logLevel", from: "info", to: "debug" },
      title: "Turn on detailed cart logs",
      service: "cart",
      origin: "ours",
      diff: "- logLevel: info\n+ logLevel: debug",
    },
    {
      id: "c3",
      at: 45_000,
      op: { t: "deploy", service: "gateway", commit: "a90d3f8" },
      title: "New holiday banner",
      service: "gateway",
      origin: "ours",
      diff: "- <Banner text=\"Free shipping\" />\n+ <Banner text=\"Holiday sale: 20% off\" />",
    },
  ],
  cause: ["c1"],
  answers: {
    changes: {
      summary: "Three changes before the alarm. The banner deploy came last.",
      findings: [
        { text: "The holiday banner went out 11 seconds before the alarm.", evidence: ["c3"], confidence: "medium" },
        { text: "The receipt lookup returns early without giving its database connection back.", evidence: ["c1"], confidence: "high" },
      ],
      tools: [
        { tool: "list_changes", args: { before: "0:56" }, result: "3 changes" },
        { tool: "read_diff", args: { change: "c3" }, result: "1 line changed, banner text" },
        { tool: "read_diff", args: { change: "c1" }, result: "1 line added, early return" },
      ],
    },
    traces: {
      summary: "Failed checkouts stop in Payments, waiting for the database.",
      findings: [
        { text: "Every failed checkout waited in Payments for a free database connection, then gave up.", evidence: ["trace:812", "trace:811"], confidence: "high" },
        { text: "Browse and Add to cart are not affected.", evidence: ["trace:796"], confidence: "high" },
      ],
      tools: [
        { tool: "failed_requests", args: { route: "checkout" }, result: "31 requests, all POOL_TIMEOUT" },
        { tool: "read_trace", args: { id: 812 }, result: "payments waited 2,000 ms" },
      ],
    },
    data: {
      summary: "Postgres is fast. Payments has used up its connections.",
      findings: [
        { text: "All 10 Payments connections are in use, but almost no queries are running.", evidence: ["gauge:payments_pool"], confidence: "high" },
        { text: "Query speed has not changed since the shop started.", evidence: ["query:receipts_by_shopper"], confidence: "medium" },
      ],
      tools: [
        { tool: "connection_use", args: { service: "payments" }, result: "10 of 10 in use, rising since 0:19" },
        { tool: "slowest_queries", args: { limit: 5 }, result: "slowest 9 ms, unchanged" },
      ],
    },
    lead: { summary: "Three theories, one for each change in the window.", findings: [], tools: [] },
    lead_revised: { summary: "Checkout still fails without the banner and without the detailed logs, so I now suspect the receipt lookup.", findings: [], tools: [] },
    skeptic: {
      summary: "If the receipt lookup is the cause, any shoppers are fine without it, and removing the banner must not help.",
      findings: [{ text: "Two extra tests asked for: different shoppers without the lookup, and the lookup without the banner.", evidence: ["c1", "c3"], confidence: "medium" }],
      tools: [],
    },
    fixer: { summary: "Two repairs suggested. Rolling back removes the cause. A bigger pool only delays it.", findings: [], tools: [] },
  },
  rounds: [
    [
      { id: "t1", suspects: ["c3"], from: "lead", claim: "The holiday banner deploy broke checkout.", prediction: "Without the banner, checkout stays healthy." },
      { id: "t2", suspects: ["c1"], from: "lead", claim: "The receipt lookup keeps database connections and never gives them back.", prediction: "Without the lookup, Payments never runs out of connections." },
      { id: "t3", suspects: ["c2"], from: "lead", claim: "Detailed cart logs slowed the shop down.", prediction: "With normal logs, checkout stays healthy." },
    ],
  ],
  repair: LEAK_REPAIR,
  options: [
    LEAK_REPAIR,
    {
      id: "r2",
      title: "Give Payments 30 database connections",
      why: "It buys time, but the connections would still run out.",
      actions: [{ t: "set", service: "payments", key: "poolSize", from: 10, to: 30 }],
      risk: "low",
      riskReason: "One setting, easy to undo.",
      gradual: true,
      undo: "Set it back to 10.",
    },
  ],
};

const INDEX_REPAIR: Repair = {
  id: "r1",
  title: "Put the stock index back",
  why: "Without the index, Postgres reads the whole stock table for every page view.",
  actions: [{ t: "undo_migration", changeId: "c1" }],
  risk: "high",
  riskReason: "It changes the shared database, so it cannot go to 10% of traffic first.",
  gradual: false,
  undo: "Drop the index again. No rows are changed.",
};

export const INDEX: Story = {
  title: "Browsing is slow",
  scenarioId: "slow-shelves",
  detectedAt: 49_000,
  tapeEnd: 56_000,
  breaksAt: 25_000,
  fingerprint: { route: "browse", kind: "slow", error: null, errorRate: 0.01, p95: 1180 },
  changes: [
    {
      id: "c1",
      at: 24_000,
      op: { t: "migration", name: "drop_unused_index", up: "DROP INDEX stock_by_item;", down: "CREATE INDEX stock_by_item ON stock (item_id);" },
      title: "Remove an index that looked unused",
      service: "postgres",
      origin: "ours",
      diff: "- CREATE INDEX stock_by_item ON stock (item_id);\n+ DROP INDEX stock_by_item;",
    },
    {
      id: "c2",
      at: 40_000,
      op: { t: "deploy", service: "payments", commit: "77ac01e" },
      title: "Reword the receipt email",
      service: "payments",
      origin: "ours",
      diff: "- Thanks for your order.\n+ Thank you! Your order is on its way.",
    },
  ],
  cause: ["c1"],
  answers: {
    ...LEAK.answers,
    changes: {
      summary: "One database change and one text change.",
      findings: [{ text: "An index on the stock table was removed 25 seconds before the alarm.", evidence: ["c1"], confidence: "high" }],
      tools: [{ tool: "list_changes", args: { before: "0:49" }, result: "2 changes" }],
    },
    traces: {
      summary: "Page views wait for Inventory, which waits for Postgres.",
      findings: [{ text: "Nearly all of the extra time is spent in one stock query.", evidence: ["trace:640"], confidence: "high" }],
      tools: [{ tool: "read_trace", args: { id: 640 }, result: "postgres 1,020 ms of 1,090 ms" }],
    },
    data: {
      summary: "One query now reads the whole stock table.",
      findings: [{ text: "The stock query reads every page of the table instead of a few.", evidence: ["query:stock_by_item"], confidence: "high" }],
      tools: [{ tool: "slowest_queries", args: { limit: 5 }, result: "stock_by_item, full table read" }],
    },
  },
  rounds: [
    [
      { id: "t1", suspects: ["c1"], from: "lead", claim: "Removing the stock index made every page view read the whole table.", prediction: "With the index in place, browsing stays fast." },
      { id: "t2", suspects: ["c2"], from: "lead", claim: "The new receipt text slowed the shop down.", prediction: "Without the text change, browsing stays fast." },
    ],
  ],
  repair: INDEX_REPAIR,
  options: [INDEX_REPAIR],
};

/** Both first theories fail, and the Lead finds the cause at its second look. */
export const SECOND_LOOK: Story = {
  ...LEAK,
  rounds: [
    LEAK.rounds[0]!.filter((t) => t.suspects[0] !== "c1"),
    [{ id: "r1", suspects: ["c1"], from: "lead_revised", claim: "The receipt lookup keeps database connections until none are left.", prediction: "Without the lookup, Payments never runs out of connections." }],
  ],
};

export const UNPROVEN: Story = {
  ...LEAK,
  title: "Checkout is failing now and then",
  scenarioId: "unclear",
  fingerprint: { route: "checkout", kind: "errors", error: "BANK_TIMEOUT", errorRate: 0.17, p95: 3020 },
  cause: [],
  rounds: [
    [
      { id: "t1", suspects: ["c3"], from: "lead", claim: "The holiday banner deploy broke checkout.", prediction: "Without the banner, checkout stays healthy." },
      { id: "t2", suspects: ["c2"], from: "lead", claim: "Detailed cart logs slowed the shop down.", prediction: "With normal logs, checkout stays healthy." },
    ],
    [{ id: "r1", suspects: ["c1"], from: "lead_revised", claim: "The receipt lookup keeps database connections.", prediction: "Without the lookup, checkout stays healthy." }],
    [{ id: "t3", suspects: ["c1", "c2"], from: "combination", claim: "The receipt lookup and the detailed logs only cause trouble together.", prediction: "Without both, checkout stays healthy." }],
  ],
};
