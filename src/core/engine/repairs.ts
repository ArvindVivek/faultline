import type { Change, Repair, RepairAction } from "../types";
import { HEALTHY } from "../shop/config";

type Option = Omit<Repair, "id">;

const LOW = "It returns to a version the shop was healthy with, and it can be tried on a few shoppers first.";

/**
 * The full list of repairs that could answer a proven cause. The Fixer only chooses the order.
 * Each option says how to undo it and whether a person has to approve it.
 */
export function repairOptions(cause: Change[]): Repair[] {
  const undoable = cause.flatMap((c) => undo(c) ?? []);
  const options: Option[] = [];
  if (undoable.length > 1) {
    options.push({
      title: "Undo both changes",
      why: "Removes everything that was proven to take part.",
      actions: undoable.flatMap((o) => o.actions),
      risk: undoable.some((o) => o.risk === "high") ? "high" : "low",
      riskReason: undoable.find((o) => o.risk === "high")?.riskReason ?? LOW,
      gradual: undoable.every((o) => o.gradual),
      undo: "Apply both changes again.",
    });
  }
  options.push(...undoable);
  const around = cause.flatMap(workarounds);
  options.push(...around);
  // When our own change and the outside world each did damage, neither answer is enough alone.
  if (undoable.length > 0) {
    for (const w of around) {
      const parts = [...undoable, w];
      options.push({
        title: `${undoable.map((o) => o.title).join(", ")}, and ${w.title.charAt(0).toLowerCase()}${w.title.slice(1)}`,
        why: "Answers both parts of the cause, in case one of them alone is not enough.",
        actions: parts.flatMap((o) => o.actions),
        risk: parts.some((o) => o.risk === "high") ? "high" : "low",
        riskReason: parts.find((o) => o.risk === "high")?.riskReason ?? LOW,
        gradual: parts.every((o) => o.gradual),
        undo: parts.map((o) => o.undo).join(" "),
      });
    }
  }
  // Two outside failures cannot be undone, so each one gets its mildest answer.
  const outside = cause.map((c) => workarounds(c)[0]).filter((o) => o !== undefined);
  if (outside.length > 1) {
    options.push({
      title: outside.map((o, i) => (i === 0 ? o.title : `${o.title.charAt(0).toLowerCase()}${o.title.slice(1)}`)).join(", and "),
      why: "Answers both outside failures at once.",
      actions: outside.flatMap((o) => o.actions),
      risk: outside.some((o) => o.risk === "high") ? "high" : "low",
      riskReason: outside.find((o) => o.risk === "high")?.riskReason ?? LOW,
      gradual: outside.every((o) => o.gradual),
      undo: outside.map((o) => o.undo).join(" "),
    });
  }
  return options.map((o, i) => ({ id: `r${i + 1}`, ...o }));
}

function undo(c: Change): Option | null {
  switch (c.op.t) {
    case "deploy":
      return {
        title: `Roll back "${c.title}"`,
        why: `Takes the new ${c.op.service} code out and returns to the version before it.`,
        actions: [{ t: "rollback", changeId: c.id }],
        risk: "low",
        riskReason: LOW,
        gradual: true,
        undo: "Deploy the same code again.",
      };
    case "setting":
      return {
        title: `Set ${c.op.service} ${c.op.key} back to ${c.op.from}`,
        why: "Restores the value the shop was healthy with.",
        actions: [{ t: "restore_setting", changeId: c.id }],
        risk: "low",
        riskReason: LOW,
        gradual: true,
        undo: `Set ${c.op.key} to ${c.op.to} again.`,
      };
    case "migration":
      return {
        title: `Undo database migration ${c.op.name}`,
        why: "Builds the missing index again, so Postgres can stop reading the whole table.",
        actions: [{ t: "undo_migration", changeId: c.id }],
        risk: "high",
        riskReason: "It changes the live database, which every shopper shares, so it cannot be tried on a few of them first.",
        gradual: false,
        undo: "Run the migration again.",
      };
    default:
      return null; // the outside world cannot be rolled back
  }
}

function workarounds(c: Change): Option[] {
  const s = HEALTHY.settings;
  const set = (service: "gateway" | "inventory" | "payments", key: string, from: number | boolean, to: number | boolean): RepairAction => ({
    t: "set",
    service,
    key,
    from,
    to,
  });
  if (c.op.t === "traffic") {
    return [
      {
        title: "Give inventory and payments more database connections",
        why: "More requests can be served at once, so shoppers stop queueing.",
        actions: [set("inventory", "poolSize", s.inventory.poolSize, 24), set("payments", "poolSize", s.payments.poolSize, 24)],
        risk: "low",
        riskReason: "It only adds room, and it can be tried on a few shoppers first.",
        gradual: true,
        undo: "Set both pools back to 6.",
      },
      {
        title: "Show 6 in 10 browsing shoppers a waiting page",
        why: "Protects checkout by turning away part of the browsing traffic.",
        actions: [set("gateway", "shedBrowsePct", 0, 60)],
        risk: "high",
        riskReason: "Some shoppers will be turned away, so a person should agree to it.",
        gradual: true,
        undo: "Turn the waiting page off.",
      },
    ];
  }
  if (c.op.t === "bank") {
    return [
      {
        title: "Take orders now and charge cards later",
        why: "Checkout stops waiting for the bank. Payments are collected once the bank recovers.",
        actions: [set("payments", "payLater", false, true)],
        risk: "high",
        riskReason: "Orders are accepted before the card is charged, so some may turn out unpaid. A person should agree to it.",
        gradual: true,
        undo: "Turn pay later off.",
      },
    ];
  }
  return [];
}
