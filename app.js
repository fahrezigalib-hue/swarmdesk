// SwarmDesk UI wiring. All computation lives in logic.js (pure, tested).
(function () {
  "use strict";
  var S = window.SwarmDesk;
  var selected = "barbershop";
  var lastResult = null;

  var cardsEl = document.getElementById("scenario-cards");
  var budgetEl = document.getElementById("budget");
  var budgetValue = document.getElementById("budget-value");
  var customEl = document.getElementById("custom-text");

  Object.keys(S.SCENARIOS).forEach(function (id) {
    var sc = S.SCENARIOS[id];
    var btn = document.createElement("button");
    btn.className = "card" + (id === selected ? " selected" : "");
    btn.dataset.id = id;
    btn.innerHTML = '<span class="icon">' + sc.icon + '</span><span class="t">' + sc.title +
      '</span><span class="b">' + sc.business + " · budget " + S.fmtIDR(sc.budgetIDR) + "</span>";
    btn.addEventListener("click", function () { selectScenario(id); });
    cardsEl.appendChild(btn);
  });

  var legend = document.getElementById("agent-legend");
  Object.keys(S.AGENTS).forEach(function (id) {
    var a = S.AGENTS[id];
    var div = document.createElement("div");
    div.className = "agent";
    div.innerHTML = '<span class="dot" style="background:' + a.color + '"></span><span><strong>' +
      a.name + "</strong> — " + a.job + "</span>";
    legend.appendChild(div);
  });

  function syncBudgetLabel() { budgetValue.textContent = S.fmtIDR(Number(budgetEl.value)); }
  function selectScenario(id) {
    selected = id;
    customEl.value = "";
    document.querySelectorAll(".card").forEach(function (c) {
      c.classList.toggle("selected", c.dataset.id === id);
    });
    budgetEl.value = S.SCENARIOS[id].budgetIDR;
    syncBudgetLabel();
  }
  budgetEl.addEventListener("input", syncBudgetLabel);
  selectScenario(selected);

  function kpi(label, value, cls) {
    return '<div class="kpi ' + (cls || "") + '"><div class="label">' + label +
      '</div><div class="value">' + value + '</div><div class="bar"><div class="fill" style="width:' +
      value + '%"></div></div></div>';
  }

  function render(result) {
    lastResult = result;
    document.getElementById("empty-state").hidden = true;
    var box = document.getElementById("result");
    box.hidden = false;
    document.getElementById("result-title").textContent =
      result.scenario.title + " — overall " + result.rubric.overall + "/100";
    document.getElementById("result-goal").textContent =
      result.scenario.business + " · " + result.scenario.goal +
      " Total cost " + S.fmtIDR(result.rubric.totalCostIDR) + " of " + S.fmtIDR(result.budgetIDR) +
      " cap · finishes " + S.fmtClock(result.rubric.makespanMin) + ".";

    document.getElementById("kpis").innerHTML =
      kpi("Completeness", result.rubric.completeness) +
      kpi("Risk (safer = higher)", result.rubric.risk) +
      kpi("Cost discipline", result.rubric.cost) +
      kpi("Time efficiency", result.rubric.time);

    var conf = document.getElementById("conflicts");
    if (!result.conflicts.length) {
      conf.innerHTML = '<p class="none">✓ No conflicts: the draft plan was already feasible.</p>';
    } else {
      conf.innerHTML = result.conflicts.map(function (c) {
        return '<div class="conflict"><span class="type">' + c.type + "</span><br>" + c.detail +
          '<div class="resolution">' + c.resolution + "</div></div>";
      }).join("");
    }

    var tbody = document.querySelector("#plan-table tbody");
    tbody.innerHTML = result.plan.map(function (t) {
      var a = S.AGENTS[t.owner];
      return "<tr><td>" + S.fmtClock(t.slot) + "</td><td>" + t.title + '</td><td><span class="owner-chip" style="background:' +
        a.color + '">' + a.name + "</span></td><td>" + t.dur + " min</td><td>" + S.fmtIDR(t.cost) + "</td></tr>";
    }).join("");

    document.getElementById("trace").innerHTML = result.trace.map(function (m) {
      var a = S.AGENTS[m.from];
      return '<li><span class="step">' + m.step + '</span><span class="who" style="color:' + a.color + '">' +
        a.name + '</span><span><span class="kind">' + m.type + " → " + m.to + ":</span> " + m.message + "</span></li>";
    }).join("");
  }

  function runSwarm() {
    var custom = customEl.value.trim();
    var result = S.run(custom
      ? { customText: custom, budgetIDR: Number(budgetEl.value) }
      : { scenarioId: selected, budgetIDR: Number(budgetEl.value) });
    render(result);
  }
  document.getElementById("run-btn").addEventListener("click", runSwarm);

  function download(name, text, type) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  document.getElementById("export-md").addEventListener("click", function () {
    if (lastResult) download("swarmdesk-plan.md", S.exportMarkdown(lastResult), "text/markdown");
  });
  document.getElementById("export-txt").addEventListener("click", function () {
    if (lastResult) download("swarmdesk-plan.txt", S.exportMarkdown(lastResult), "text/plain");
  });
  document.getElementById("copy-plan").addEventListener("click", function () {
    if (lastResult && navigator.clipboard) navigator.clipboard.writeText(S.exportMarkdown(lastResult));
  });

  // Deep-link / screenshot support: ?scenario=clinic&autorun=1 or ?custom=...&autorun=1
  var params = new URLSearchParams(location.search);
  if (params.get("scenario") && S.SCENARIOS[params.get("scenario")]) selectScenario(params.get("scenario"));
  if (params.get("custom")) customEl.value = params.get("custom");
  if (params.get("budget")) { budgetEl.value = params.get("budget"); syncBudgetLabel(); }
  if (params.get("autorun") === "1") runSwarm();
})();
