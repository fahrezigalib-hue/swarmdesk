// SwarmDesk — deterministic multi-agent operations simulator for small businesses.
// Pure logic, fully offline, no external APIs. This is a transparent RULE-BASED
// agent engine (not an LLM): four agents with fixed policies exchange messages
// on a bus, detect conflicts from the plan data itself, resolve them with
// documented rules, and score the final plan on a rubric. Same input always
// produces the same trace, so every run is auditable and testable.
(function (root) {
  "use strict";

  var AGENTS = {
    planner:    { id: "planner",    name: "Planner",    color: "#2563eb", job: "Decomposes the goal into owned subtasks with dependencies" },
    researcher: { id: "researcher", name: "Researcher", color: "#059669", job: "Gathers facts: capacity, prices, lead times, constraints" },
    critic:     { id: "critic",     name: "Critic",     color: "#dc2626", job: "Detects conflicts and scores the plan on a rubric" },
    executor:   { id: "executor",   name: "Executor",   color: "#d97706", job: "Schedules the plan and applies conflict resolutions" }
  };

  // Each task: owner agent, slot (minutes from opening, for overlap checks),
  // duration, cost in IDR, shared resource, dependency, risk 1-5.
  var SCENARIOS = {
    barbershop: {
      id: "barbershop", icon: "✂", title: "Barbershop booking day",
      business: "Barbershop, 3 chairs, Saturday peak",
      goal: "Fill Saturday 09:00-17:00 without double-booking a barber or blowing the promo budget.",
      budgetIDR: 300000,
      facts: [
        "3 barbers on shift, 45 min per cut, 10 min chair cleaning between clients",
        "Online bookings peak 10:00-13:00; walk-ins arrive unannounced",
        "Promo budget cap for the day: Rp300.000"
      ],
      tasks: [
        { id: "b1", title: "Confirm 14 online bookings by WhatsApp", owner: "executor", slot: 0,   dur: 30, cost: 0,      resource: "front-desk", deps: [],     risk: 1 },
        { id: "b2", title: "Assign Andi: cut + beard trim (booking A)", owner: "executor", slot: 60,  dur: 45, cost: 0,      resource: "barber-andi", deps: ["b1"], risk: 2 },
        { id: "b3", title: "Assign Andi: colouring session (booking B)", owner: "executor", slot: 75,  dur: 60, cost: 40000,  resource: "barber-andi", deps: ["b1"], risk: 3 },
        { id: "b4", title: "Run 20% Saturday promo blast", owner: "executor", slot: 90,  dur: 15, cost: 300000, resource: "promo",       deps: [],     risk: 4 },
        { id: "b5", title: "Hold 1 chair for walk-ins every hour", owner: "planner",  slot: 120, dur: 20, cost: 0,      resource: "chair-3",     deps: ["b1"], risk: 2 },
        { id: "b6", title: "Restock pomade and blades before peak", owner: "executor", slot: 30,  dur: 25, cost: 120000, resource: "front-desk",  deps: [],     risk: 2 },
        { id: "b7", title: "Send review requests to finished clients", owner: "executor", slot: 420, dur: 20, cost: 0,     resource: "front-desk",  deps: ["b2"], risk: 1 }
      ]
    },
    clinic: {
      id: "clinic", icon: "✚", title: "Clinic queue morning",
      business: "Small clinic, 1 doctor, 2 nurses, 40 patients",
      goal: "See urgent patients first, keep average wait under 30 minutes, never double-book the doctor room.",
      budgetIDR: 500000,
      facts: [
        "1 doctor room, 12 min average consult, lab results take 45 min",
        "6 of 40 patients flagged urgent at triage",
        "Pharmacy stock check needed before the afternoon shift"
      ],
      tasks: [
        { id: "c1", title: "Triage all arrivals, flag urgent cases", owner: "researcher", slot: 0,   dur: 30, cost: 0,      resource: "triage-desk", deps: [],     risk: 3 },
        { id: "c2", title: "Doctor consults: urgent batch first", owner: "executor",    slot: 35,  dur: 72, cost: 0,      resource: "doctor-room", deps: ["c1"], risk: 3 },
        { id: "c3", title: "Doctor consults: regular batch", owner: "executor",         slot: 180, dur: 96, cost: 0,      resource: "doctor-room", deps: ["c1"], risk: 2 },
        { id: "c4", title: "Send lab samples, collect results", owner: "executor",       slot: 110, dur: 50, cost: 180000, resource: "lab",         deps: ["c2"], risk: 3 },
        { id: "c5", title: "Review lab results with patients", owner: "executor",        slot: 130, dur: 36, cost: 0,      resource: "doctor-room", deps: ["c4"], risk: 4 },
        { id: "c6", title: "Pharmacy stock check and reorder", owner: "researcher",     slot: 120, dur: 30, cost: 420000, resource: "pharmacy",    deps: [],     risk: 2 },
        { id: "c7", title: "SMS reminders for tomorrow's appointments", owner: "executor", slot: 240, dur: 20, cost: 60000, resource: "front-desk",  deps: ["c1"], risk: 1 }
      ]
    },
    inventory: {
      id: "inventory", icon: "▦", title: "Shop inventory restock",
      business: "Neighbourhood shop, 120 SKUs, weekly restock",
      goal: "Restock fast movers before they run out, stay inside the weekly budget and the storeroom capacity.",
      budgetIDR: 2500000,
      facts: [
        "Rice, oil and sugar sell out in 2 days at current pace",
        "Main supplier lead time 3 days; backup supplier 1 day at +12% price",
        "Storeroom holds 40 cartons; 18 already occupied"
      ],
      tasks: [
        { id: "i1", title: "Count stock of top 30 fast movers", owner: "researcher", slot: 0,   dur: 60, cost: 0,       resource: "storeroom", deps: [],     risk: 2 },
        { id: "i2", title: "Order rice + oil from main supplier", owner: "executor",   slot: 70,  dur: 20, cost: 1600000, resource: "supplier",  deps: ["i1"], risk: 3 },
        { id: "i3", title: "Order sugar + eggs from backup supplier", owner: "executor", slot: 80, dur: 20, cost: 950000,  resource: "supplier",  deps: ["i1"], risk: 3 },
        { id: "i4", title: "Receive and shelve delivery (30 cartons)", owner: "executor", slot: 200, dur: 90, cost: 100000, resource: "storeroom", deps: ["i2"], risk: 4 },
        { id: "i5", title: "Update price tags for 12 changed items", owner: "executor", slot: 300, dur: 35, cost: 0,      resource: "front-desk", deps: ["i4"], risk: 1 },
        { id: "i6", title: "Promo bundle for slow-moving snacks", owner: "planner",    slot: 320, dur: 25, cost: 150000,  resource: "promo",     deps: ["i1"], risk: 2 }
      ]
    }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fmtIDR(n) { return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function fmtClock(min) {
    var h = 9 + Math.floor(min / 60), m = min % 60;
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }

  // Build a scenario from free text: keyword rules pick a decomposition.
  function customScenario(text) {
    var t = (text || "").toLowerCase();
    var tasks = [
      { id: "x1", title: "Clarify goal and success criteria: " + (text || "custom task").slice(0, 60), owner: "planner", slot: 0, dur: 20, cost: 0, resource: "desk", deps: [], risk: 2 },
      { id: "x2", title: "Gather facts: capacity, prices, constraints", owner: "researcher", slot: 25, dur: 35, cost: 0, resource: "desk", deps: ["x1"], risk: 2 }
    ];
    if (/book|reserv|jadwal|appointment/.test(t)) {
      tasks.push({ id: "x3", title: "Open booking slots and confirm requests", owner: "executor", slot: 65, dur: 40, cost: 50000, resource: "front-desk", deps: ["x2"], risk: 3 });
      tasks.push({ id: "x4", title: "Send reminders and handle reschedules", owner: "executor", slot: 80, dur: 30, cost: 30000, resource: "front-desk", deps: ["x3"], risk: 3 });
    } else if (/stok|stock|invent|restock|barang/.test(t)) {
      tasks.push({ id: "x3", title: "Count current stock and flag low items", owner: "researcher", slot: 65, dur: 45, cost: 0, resource: "storeroom", deps: ["x2"], risk: 2 });
      tasks.push({ id: "x4", title: "Order replacements within budget cap", owner: "executor", slot: 115, dur: 25, cost: 800000, resource: "supplier", deps: ["x3"], risk: 4 });
    } else if (/promo|marketing|jualan|sales|iklan/.test(t)) {
      tasks.push({ id: "x3", title: "Draft promo offer and target audience", owner: "planner", slot: 65, dur: 30, cost: 0, resource: "desk", deps: ["x2"], risk: 2 });
      tasks.push({ id: "x4", title: "Publish promo and track redemptions", owner: "executor", slot: 100, dur: 30, cost: 250000, resource: "promo", deps: ["x3"], risk: 4 });
    } else {
      tasks.push({ id: "x3", title: "Execute the main work block", owner: "executor", slot: 65, dur: 60, cost: 100000, resource: "desk", deps: ["x2"], risk: 3 });
      tasks.push({ id: "x4", title: "Verify result against the goal", owner: "critic", slot: 130, dur: 25, cost: 0, resource: "desk", deps: ["x3"], risk: 2 });
    }
    tasks.push({ id: "x5", title: "Final check and handover summary", owner: "critic", slot: 200, dur: 20, cost: 0, resource: "desk", deps: ["x4"], risk: 1 });
    return {
      id: "custom", icon: "✎", title: "Custom task", business: "Your business",
      goal: text || "Custom operations task", budgetIDR: 1000000,
      facts: ["No preset facts: Researcher works from the task text and default constraints"],
      tasks: tasks
    };
  }

  // --- Conflict detection: pure rules over the plan data -------------------
  function detectConflicts(tasks, budgetIDR) {
    var conflicts = [];
    // 1) Same resource, overlapping time window.
    for (var i = 0; i < tasks.length; i++) for (var j = i + 1; j < tasks.length; j++) {
      var a = tasks[i], b = tasks[j];
      if (a.resource === b.resource && a.slot < b.slot + b.dur && b.slot < a.slot + a.dur) {
        conflicts.push({ type: "resource-overlap", between: [a.id, b.id],
          detail: '"' + a.title + '" and "' + b.title + '" both need ' + a.resource +
                  " at " + fmtClock(Math.max(a.slot, b.slot)) + "." });
      }
    }
    // 2) Dependency starts before its prerequisite ends.
    tasks.forEach(function (t) {
      t.deps.forEach(function (d) {
        var dep = tasks.filter(function (x) { return x.id === d; })[0];
        if (dep && t.slot < dep.slot + dep.dur) {
          conflicts.push({ type: "dependency", between: [dep.id, t.id],
            detail: '"' + t.title + '" starts ' + fmtClock(t.slot) + ' but depends on "' +
                    dep.title + '" which ends ' + fmtClock(dep.slot + dep.dur) + "." });
        }
      });
    });
    // 3) Total cost over budget.
    var total = tasks.reduce(function (s, t) { return s + t.cost; }, 0);
    if (total > budgetIDR) {
      var biggest = tasks.slice().sort(function (x, y) { return y.cost - x.cost; })[0];
      conflicts.push({ type: "budget", between: [biggest.id],
        detail: "Plan costs " + fmtIDR(total) + ", over the " + fmtIDR(budgetIDR) +
                ' cap. Largest item: "' + biggest.title + '" (' + fmtIDR(biggest.cost) + ")." });
    }
    // 4) High-risk task with no critic-owned verification after it.
    tasks.forEach(function (t) {
      if (t.risk >= 4) {
        var verified = tasks.some(function (x) { return x.owner === "critic" && x.deps.indexOf(t.id) >= 0; });
        if (!verified) conflicts.push({ type: "unverified-risk", between: [t.id],
          detail: '"' + t.title + '" is risk ' + t.risk + "/5 with no verification step after it." });
      }
    });
    return conflicts;
  }

  // --- Resolution rules: mutate a copy of the plan, log every change -------
  function resolveConflicts(tasks, conflicts, budgetIDR) {
    // Iterate: a reschedule can itself create a new overlap, so re-detect and
    // resolve again (max 6 passes) until the plan is actually feasible.
    var plan = clone(tasks), log = [], pending = conflicts;
    for (var pass = 0; pass < 6 && pending.length; pass++) {
      var stepResult = resolvePass(plan, pending, budgetIDR);
      plan = stepResult.plan;
      log = log.concat(stepResult.conflicts);
      pending = detectConflicts(plan, budgetIDR);
    }
    plan.sort(function (x, y) { return x.slot - y.slot; });
    return { plan: plan, conflicts: log };
  }

  function resolvePass(tasks, conflicts, budgetIDR) {
    var plan = clone(tasks), log = [];
    function byId(id) { return plan.filter(function (t) { return t.id === id; })[0]; }
    conflicts.forEach(function (c) {
      if (c.type === "resource-overlap") {
        var a = byId(c.between[0]), b = byId(c.between[1]);
        var later = a.slot <= b.slot ? b : a, earlier = later === a ? b : a;
        var old = later.slot;
        later.slot = earlier.slot + earlier.dur + 10; // 10 min turnaround buffer
        c.resolution = 'Rescheduled "' + later.title + '" from ' + fmtClock(old) + " to " +
                       fmtClock(later.slot) + " (after " + earlier.resource + " frees up, +10 min buffer).";
      } else if (c.type === "dependency") {
        var dep = byId(c.between[0]), t = byId(c.between[1]);
        var oldD = t.slot;
        t.slot = dep.slot + dep.dur;
        c.resolution = 'Moved "' + t.title + '" from ' + fmtClock(oldD) + " to " + fmtClock(t.slot) +
                       ', right after "' + dep.title + '" finishes.';
      } else if (c.type === "budget") {
        var total = plan.reduce(function (s, x) { return s + x.cost; }, 0);
        var over = total - budgetIDR;
        // Trim the largest discretionary (promo/supplier) items first, 60% floor.
        var candidates = plan.filter(function (x) { return x.cost > 0; })
                             .sort(function (x, y) { return y.cost - x.cost; });
        var cuts = [];
        for (var k = 0; k < candidates.length && over > 0; k++) {
          var item = candidates[k], floor = Math.round(item.cost * 0.6);
          var cut = Math.min(over, item.cost - floor);
          if (cut > 0) { item.cost -= cut; over -= cut; cuts.push('"' + item.title + '" trimmed by ' + fmtIDR(cut)); }
        }
        c.resolution = "Budget trim: " + cuts.join("; ") + ". New total " +
                       fmtIDR(plan.reduce(function (s, x) { return s + x.cost; }, 0)) +
                       " (cap " + fmtIDR(budgetIDR) + ").";
      } else if (c.type === "unverified-risk") {
        var src = byId(c.between[0]);
        plan.push({ id: src.id + "-check", title: "Critic verification: " + src.title, owner: "critic",
                    slot: src.slot + src.dur, dur: 15, cost: 0, resource: "desk", deps: [src.id], risk: 1 });
        c.resolution = 'Added a 15 min Critic verification step after "' + src.title + '".';
      }
      log.push(c);
    });
    plan.sort(function (x, y) { return x.slot - y.slot; });
    return { plan: plan, conflicts: log };
  }

  // --- Rubric: 0-100 each, formulas documented in README -------------------
  function scoreRubric(plan, conflicts, budgetIDR) {
    var totalCost = plan.reduce(function (s, t) { return s + t.cost; }, 0);
    var makespan = Math.max.apply(null, plan.map(function (t) { return t.slot + t.dur; }));
    var owners = {};
    plan.forEach(function (t) { owners[t.owner] = true; });
    var completeness = Math.round(
      (plan.length >= 6 ? 60 : plan.length * 10) +
      (Object.keys(owners).length >= 3 ? 25 : Object.keys(owners).length * 8) +
      (plan.some(function (t) { return t.owner === "critic"; }) ? 15 : 0));
    var avgRisk = plan.reduce(function (s, t) { return s + t.risk; }, 0) / plan.length;
    var risk = Math.round(Math.max(0, 100 - (avgRisk - 1) * 18 - conflicts.length * 2));
    var cost = totalCost <= budgetIDR
      ? Math.round(100 - (totalCost / budgetIDR) * 25)
      : Math.max(0, Math.round(75 - ((totalCost - budgetIDR) / budgetIDR) * 100));
    var time = Math.round(Math.max(20, 100 - Math.max(0, makespan - 240) / 6));
    return {
      completeness: Math.min(100, completeness), risk: risk, cost: cost, time: time,
      overall: Math.round((completeness + risk + cost + time) / 4),
      totalCostIDR: totalCost, makespanMin: makespan
    };
  }

  // --- Main run: message bus trace -----------------------------------------
  function run(input) {
    input = input || {};
    var scenario = input.customText ? customScenario(input.customText)
                                     : clone(SCENARIOS[input.scenarioId] || SCENARIOS.barbershop);
    var budgetIDR = input.budgetIDR || scenario.budgetIDR;
    var trace = [], step = 0;
    function say(from, to, type, message) {
      trace.push({ step: ++step, from: from, to: to, type: type, message: message });
    }

    say("planner", "all", "goal", "Goal received: " + scenario.goal);
    say("planner", "researcher", "request", "Decomposed into " + scenario.tasks.length +
        " subtasks. Researcher, confirm the facts before we schedule.");
    scenario.facts.forEach(function (f) { say("researcher", "planner", "fact", f); });
    scenario.tasks.forEach(function (t) {
      say("planner", t.owner, "assign", '"' + t.title + '" -> ' + AGENTS[t.owner].name +
          ", " + fmtClock(t.slot) + ", " + t.dur + " min, " + fmtIDR(t.cost) +
          (t.deps.length ? ", after " + t.deps.join(", ") : ""));
    });

    var conflicts = detectConflicts(scenario.tasks, budgetIDR);
    if (conflicts.length === 0) {
      say("critic", "all", "verdict", "No conflicts found. Plan is feasible as drafted.");
    } else {
      say("critic", "planner", "alert", conflicts.length + " conflict(s) detected. Holding execution until resolved.");
      conflicts.forEach(function (c) { say("critic", "executor", "conflict", "[" + c.type + "] " + c.detail); });
    }

    var resolved = resolveConflicts(scenario.tasks, conflicts, budgetIDR);
    resolved.conflicts.forEach(function (c) {
      say("executor", "critic", "resolution", c.resolution);
    });
    var remaining = detectConflicts(resolved.plan, budgetIDR)
      .filter(function (c) { return c.type !== "unverified-risk"; });
    say("critic", "all", "verdict", remaining.length === 0
      ? "Re-check passed: no resource, dependency or budget conflicts remain."
      : "Re-check: " + remaining.length + " conflict(s) still open, flagged in the plan.");

    var rubric = scoreRubric(resolved.plan, resolved.conflicts, budgetIDR);
    say("critic", "all", "score", "Rubric: completeness " + rubric.completeness + ", risk " + rubric.risk +
        ", cost " + rubric.cost + ", time " + rubric.time + " -> overall " + rubric.overall + "/100.");
    say("executor", "all", "done", "Final plan ready: " + resolved.plan.length + " steps, total " +
        fmtIDR(rubric.totalCostIDR) + ", finishes by " + fmtClock(rubric.makespanMin) + ".");

    return {
      scenario: { id: scenario.id, title: scenario.title, business: scenario.business,
                  goal: scenario.goal, facts: scenario.facts },
      budgetIDR: budgetIDR, trace: trace, conflicts: resolved.conflicts,
      plan: resolved.plan, rubric: rubric, remainingConflicts: remaining.length
    };
  }

  function exportMarkdown(result) {
    var lines = ["# SwarmDesk plan — " + result.scenario.title, "",
      "**Business:** " + result.scenario.business,
      "**Goal:** " + result.scenario.goal,
      "**Budget cap:** " + fmtIDR(result.budgetIDR) + " · **Total cost:** " + fmtIDR(result.rubric.totalCostIDR) +
      " · **Overall score:** " + result.rubric.overall + "/100", "",
      "## Final plan", "",
      "| Time | Step | Owner | Duration | Cost |", "|---|---|---|---|---|"];
    result.plan.forEach(function (t) {
      lines.push("| " + fmtClock(t.slot) + " | " + t.title + " | " + AGENTS[t.owner].name +
                 " | " + t.dur + " min | " + fmtIDR(t.cost) + " |");
    });
    lines.push("", "## Conflicts detected and resolved", "");
    if (!result.conflicts.length) lines.push("- None.");
    result.conflicts.forEach(function (c) {
      lines.push("- **[" + c.type + "]** " + c.detail);
      lines.push("  - Resolution: " + c.resolution);
    });
    lines.push("", "## Rubric", "",
      "- Completeness: " + result.rubric.completeness + "/100",
      "- Risk (higher = safer): " + result.rubric.risk + "/100",
      "- Cost discipline: " + result.rubric.cost + "/100",
      "- Time efficiency: " + result.rubric.time + "/100",
      "", "## Agent trace", "");
    result.trace.forEach(function (m) {
      lines.push(m.step + ". **" + AGENTS[m.from].name + " -> " + m.to + "** (" + m.type + "): " + m.message);
    });
    lines.push("", "_Generated by SwarmDesk, a deterministic rule-based multi-agent simulator. No external AI API was called._");
    return lines.join("\n");
  }

  var api = { AGENTS: AGENTS, SCENARIOS: SCENARIOS, run: run, detectConflicts: detectConflicts,
              resolveConflicts: resolveConflicts, scoreRubric: scoreRubric,
              customScenario: customScenario, exportMarkdown: exportMarkdown,
              fmtIDR: fmtIDR, fmtClock: fmtClock };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SwarmDesk = api;
})(typeof window !== "undefined" ? window : globalThis);
