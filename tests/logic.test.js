// SwarmDesk logic tests — run: node tests/logic.test.js
const assert = require("assert");
const S = require("../logic.js");
let n = 0;
function ok(cond, msg) { assert(cond, msg); n++; }

// 1. All three preset scenarios run and produce a full trace + plan + rubric.
for (const id of ["barbershop", "clinic", "inventory"]) {
  const r = S.run({ scenarioId: id });
  ok(r.trace.length >= 15, id + ": trace has steps");
  ok(r.plan.length >= 6, id + ": plan has steps");
  ok(r.rubric.overall > 0 && r.rubric.overall <= 100, id + ": rubric in range");
  ok(r.conflicts.length >= 1, id + ": draft plan really contains conflicts");
  ok(r.conflicts.every(c => c.resolution && c.resolution.length > 10), id + ": every conflict resolved with explanation");
  ok(r.remainingConflicts === 0, id + ": no resource/dependency/budget conflicts remain after resolution");
  ok(r.rubric.totalCostIDR <= r.budgetIDR, id + ": final cost within budget cap");
}

// 2. Determinism: same input -> identical trace and plan.
const a = S.run({ scenarioId: "clinic" });
const b = S.run({ scenarioId: "clinic" });
assert.deepStrictEqual(a.trace, b.trace); n++;
assert.deepStrictEqual(a.plan, b.plan); n++;

// 3. All four agents speak in every run.
for (const id of Object.keys(S.SCENARIOS)) {
  const speakers = new Set(S.run({ scenarioId: id }).trace.map(m => m.from));
  ok(speakers.size === 4, id + ": all 4 agents on the bus");
}

// 4. Conflict detection catches each rule type on synthetic data.
const tasks = [
  { id: "t1", title: "A", owner: "executor", slot: 0, dur: 60, cost: 900, resource: "room", deps: [], risk: 5 },
  { id: "t2", title: "B", owner: "executor", slot: 30, dur: 60, cost: 900, resource: "room", deps: ["t1"], risk: 1 }
];
const types = S.detectConflicts(tasks, 1000).map(c => c.type).sort();
assert.deepStrictEqual(types, ["budget", "dependency", "resource-overlap", "unverified-risk"]); n++;

// 5. Resolution fixes the synthetic plan.
const fixed = S.resolveConflicts(tasks, S.detectConflicts(tasks, 1000), 1000);
const left = S.detectConflicts(fixed.plan, 1000).filter(c => c.type !== "unverified-risk");
ok(left.length === 0, "resolved synthetic plan is feasible");
ok(fixed.plan.some(t => t.owner === "critic"), "verification step added for high-risk task");

// 6. Custom task: keyword decomposition + budget honoured.
const custom = S.run({ customText: "Plan a promo for slow stock this weekend", budgetIDR: 200000 });
ok(custom.scenario.id === "custom", "custom scenario built");
ok(custom.plan.length >= 5, "custom plan decomposed");
ok(custom.rubric.totalCostIDR <= 200000, "custom budget cap honoured after trim");
const booking = S.run({ customText: "Handle booking requests for tomorrow" });
ok(booking.plan.some(t => /booking/i.test(t.title)), "booking keywords route to booking steps");

// 7. Tighter budget never increases total cost.
const loose = S.run({ scenarioId: "inventory", budgetIDR: 3000000 });
const tight = S.run({ scenarioId: "inventory", budgetIDR: 1500000 });
ok(tight.rubric.totalCostIDR <= loose.rubric.totalCostIDR, "tighter cap -> cheaper or equal plan");

// 8. Export contains plan, conflicts, rubric and trace.
const md = S.exportMarkdown(S.run({ scenarioId: "barbershop" }));
for (const s of ["# SwarmDesk plan", "## Final plan", "## Conflicts", "## Rubric", "## Agent trace", "Planner", "Critic"]) {
  ok(md.includes(s), "export contains: " + s);
}

// 9. Formatting helpers.
ok(S.fmtIDR(1500000) === "Rp1.500.000", "IDR formatting");
ok(S.fmtClock(0) === "09:00" && S.fmtClock(75) === "10:15", "clock formatting");

console.log("SwarmDesk: " + n + " tests passed");
