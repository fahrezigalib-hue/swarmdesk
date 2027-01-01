# SwarmDesk

**A multi-agent operations simulator for small businesses (UMKM).** Four agents — Planner, Researcher, Critic, Executor — plan a business day together, detect real conflicts in the draft plan, resolve them with documented rules, and score the result on a rubric. Fully offline, deterministic, no API keys, no accounts.

Built for **MACHINE AGE by Paramam** (Devpost).

## Try it

Open `index.html` in any browser. No build step, no server, no network.

1. Pick a scenario (barbershop booking day, clinic queue morning, shop inventory restock) or describe your own task.
2. Adjust the budget cap if you like.
3. Press **Run the swarm** and watch the message-bus trace: decomposition, fact gathering, conflict detection, resolution, rubric scoring.
4. Download the final plan as Markdown or plain text, or copy it.

Deep links for demos/screenshots: `index.html?scenario=clinic&autorun=1`, `index.html?custom=Plan%20a%20promo&autorun=1`.

## How the agent engine works (AI implementation)

SwarmDesk is honest about what it is: a **transparent rule-based agent engine, not an LLM**. No external AI API is called at runtime. That is a deliberate design choice for small businesses: the plan must be reproducible, auditable, and free to run.

- **Planner** decomposes the goal into owned subtasks with dependencies, durations, costs, shared resources and risk levels (1–5). For custom tasks, keyword rules (booking / stock / promo / generic) choose the decomposition.
- **Researcher** supplies the facts that constrain the plan: capacity, lead times, prices, budget caps.
- **Executor** schedules the draft plan.
- **Critic** runs four conflict detectors over the plan data itself:
  1. *resource-overlap* — two tasks need the same resource (a barber, the doctor room, the storeroom) at the same time;
  2. *dependency* — a task starts before its prerequisite ends;
  3. *budget* — total cost exceeds the cap;
  4. *unverified-risk* — a risk ≥ 4 task has no verification step after it.
- **Resolution rules** then repair the plan: reschedule the later task after the resource frees up (+10 min turnaround buffer), move a dependent task to start when its prerequisite ends, trim the largest cost items (60% floor per pass) until the cap is met, and insert a 15-minute Critic verification step after high-risk work. Resolution iterates (max 6 passes) because a reschedule can itself create a new overlap; the Critic re-checks until the plan is feasible.
- **Rubric scoring** (0–100 each): completeness (plan size, agent coverage, critic presence), risk (average task risk, conflict count), cost discipline (spend vs. cap), time efficiency (makespan vs. a 4-hour reference). Formulas live in `scoreRubric()` in `logic.js`.

Every message between agents is recorded on the trace, so a business owner can see *why* the plan looks the way it does — the audit trail is the product.

### Where an LLM would plug in

The architecture separates orchestration (this engine) from generation. In production, the Planner's decomposition and the Researcher's fact gathering could be backed by an LLM with tool access, while the Critic's conflict detectors and rubric stay deterministic as a safety layer that verifies whatever the LLM proposes. SwarmDesk demonstrates that verification layer working end to end.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure |
| `style.css` | Responsive styling, agent colour system |
| `app.js` | UI wiring (scenario cards, trace rendering, export) |
| `logic.js` | Pure agent engine: scenarios, conflict detection/resolution, rubric, export |
| `tests/logic.test.js` | Node test suite (43 assertions) |
| `screenshots/` | Real rendered screenshots of the app |
| `demo.mp4` | 2–5 minute narrated demo with burned-in captions |
| `build-video.py` | Script that produced `demo.mp4` (edge-tts word-boundary captions + ffmpeg) |
| `DEVPOST-DRAFT.md` | Submission draft (not yet submitted) |

## Tests

```bash
node tests/logic.test.js
# SwarmDesk: 43 tests passed
```

Tests cover: all scenarios feasible after resolution, determinism (same input → identical trace), all four agents speaking, each conflict rule on synthetic data, custom-task routing, budget monotonicity, and export contents.

## AI disclosure

SwarmDesk was built solo by a student in Indonesia with the help of an AI coding agent, and this is disclosed in the submission. The demo narration is text-to-speech. The app itself calls no AI service at runtime.

## License

MIT — see `LICENSE`.
