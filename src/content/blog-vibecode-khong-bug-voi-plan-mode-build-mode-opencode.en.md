# Bug-Free Vibe Coding: Master Plan Mode & Build Mode in OpenCode

AI coding agents in the terminal are fast — but if you let an agent read and edit your code in the same breath, that speed easily becomes the speed at which it breaks your repo. This article shares the exact workflow I use daily with OpenCode: **Plan Mode → Verify → Build Mode**. Three steps, one `Tab` key, and the agent stops being a blind code-generating machine and becomes a Senior Reviewer standing next to you.

## The Biggest Pain of "Vibe Coding" with an AI Agent in the Terminal

AI coding agents are fast and eager. The problem is that eagerness comes without knowledge of *your* codebase. The kinds of good-intentioned breakage I see most often:

- **Misreading the prompt:** You say "add tracking to the checkout button," and the agent interprets it as wiring up the login button and the delete-account button too.
- **Touching files that already work:** The longer a file and the more hidden logic it carries, the more likely the agent edits exactly where it shouldn't.
- **Rebuilding what already exists:** The repo already has a helper; the agent doesn't read carefully and writes an identical one — or worse, rewrites an entire stable module.
- **Breaking your existing architecture:** Your project's conventions (file naming, folder structure, error-handling patterns) get "creatively" reinvented based on habits from other projects.

The root cause is not the model's capability. It's that you let the AI **read and edit at the same time** — blind execution, with no cross-check against the real codebase before the first line of code is written. Once the agent has edited 15 files and you discover it misunderstood the request, the cost is no longer "fix one line" — it's reading diffs, reverting, debugging, and cleaning up.

## What Plan Mode in OpenCode Is, and Why It's a Lifesaver

Plan Mode is OpenCode's **read-only / non-executing** mode. With Plan Mode on, the agent can freely:

- Read files, search the repo, inspect `git diff` and commit history
- Cross-check database schemas, verify routes, trace how modules integrate
- Flag conflicts between a new request and the code that already runs

In exchange, it is **hard-locked** out of editing or deleting files, or running commands that change your system. It may only read and plan — never touch your repo.

That lock sounds restrictive, but it's the whole point. It turns the AI from a blind code typist into a **Senior Reviewer** who surfaces risk before it becomes bugs:

1. **Spotting drift between the request and reality.** A classic example: you ask to "add new funnel tracking for the paywall," and the agent scans the repo and reports that the event table, ingestion endpoint, and dashboard *already exist* — the only missing piece is running a 7-day measurement baseline. Without Plan Mode, you'd have spent an afternoon "building" something that exists, or worse, ending up with two parallel tracking systems.
2. **Catching ambiguity early.** Edge cases, unclear API shapes, side effects on older modules — all of it surfaces during planning, while settling it still costs nothing. Deciding on paper is far cheaper than deciding in production.
3. **Keeping the repo clean.** A wrong plan gets fixed as a plan. No junk diffs, no `git reset` cleanup, no re-reading hundreds of lines the agent decided to "improve" on its own.

> In short: Build Mode decides how *fast* the agent works. Plan Mode decides *what* it works on. Doing the wrong thing quickly has no value.

## The 3-Step Bug-Free Vibe Coding Workflow: Plan Mode → Verify → Build Mode

### Step 1 — Turn on Plan Mode in OpenCode and throw in your request

Open the terminal, switch to Plan Mode, and hand over the request with real context: the feature you want, the boundaries it must not cross, and the definition of done. The most useful thing you can ask for is a **structured plan**, including:

- The list of files it intends to create or edit, and why each one is touched
- Every point where the request *drifts* from the current repo (does this already exist? which modules will be affected?)
- Open questions that need your decision before any code is written

Let the agent scan the codebase for you. This is the most time-consuming part for a human and the cheapest for an agent — as long as it isn't allowed to edit files yet.

### Step 2 — Verify and lock the plan in 30 seconds

This is the step that produces the entire effect of the workflow. Read the plan like a tech lead reviewing a pull request:

- Cut the extras the agent added on its own (usually "while I'm here, let me refactor…" scope creep)
- Correct any misreadings of your request — on paper, at zero cost
- Answer the remaining ambiguous questions definitively

Thirty seconds here saves hours of debugging later. If the plan names the right files and the right behavior, you're holding a blueprint you can trust.

### Step 3 — Switch to Build Mode (`Tab`) and execute in one go

When the plan is solid, switch to **Build Mode** with the `Tab` key and give the execution order. Now the agent no longer has to guess your intent — it follows the approved blueprint: right files, right scope, right acceptance criteria. The agent's job shifts from "figure out what to do" to "build exactly what we agreed," and first-try correctness jumps. You still review the final diff as usual, but now that diff implements a verified plan.

## Quick Comparison: Blind Vibe Coding vs. Plan Mode → Build Mode

| Criterion | Blind vibe coding (blind execution) | Plan Mode → Verify → Build Mode |
|---|---|---|
| **Risk of editing the wrong file** | High — the agent edits immediately based on its first understanding, often touching stable files/modules | Low — the file list is approved up front; anything outside it stays untouched |
| **Debug / rollback time** | Large — mistakes surface after many files changed; heavy diff reading and `git reset` cleanup | Small — fix the plan for free; once in Build Mode, rollback is rarely needed |
| **Fit with existing architecture** | Low — easy to duplicate existing features, break conventions and project patterns | High — Plan Mode diffs the request against real code and flags duplication/drift before building |
| **Developer experience** | Stressful — constantly wondering "what did the agent just change?" | In control — you play tech lead approving the plan, the agent plays builder executing the blueprint |

## Practical Tips to Get the Most out of Plan Mode in OpenCode

- **Keep `AGENTS.md` / `architecture.md` as your source of truth.** These two files are the most valuable assets in a repo used with AI agents: working rules, routes, data tables, architectural constraints. When Plan Mode reads them first, most misunderstandings never happen. If your repo doesn't have them, create them before vibe coding anything serious.
- **Never ignore a "drift detected" warning.** When Plan Mode reports "half of this feature already exists in the repo" or "this conflicts with the current convention," that's the workflow saving you. Read it carefully and resolve it before switching to Build Mode.
- **State the scope boundary in one sentence.** Say "only touch X, don't touch Y" up front — an agent respects a boundary written into the plan far more than one that only exists in your head.
- **Still verify after Build Mode finishes.** Run real checks (tests/build/production verification) before declaring done. Plan Mode reduces bugs; it isn't magic that eliminates them.
- **Save good prompts and lessons in PinNote.** Prompts that worked, blueprints you've approved, and lessons from past agent misunderstandings are assets worth keeping. I store mine in [PinNote](https://shday.app/pinnote) — local-first notes that open instantly in the terminal/extension, so next time I can re-fire a proven prompt instead of writing it from scratch.

## Conclusion

Bug-free vibe coding doesn't come from picking a stronger model. It comes from a disciplined workflow: let the agent **read and argue first** (Plan Mode), you **verify and decide** (Verify), then let the agent **build** (Build Mode). Fixing a plan takes 30 seconds. Fixing a repo an agent broke takes an afternoon — and sometimes your trust in the whole workflow.

Next time you're about to unleash an AI agent on your terminal, give it a plan to follow instead of a vague request to guess at. Your repo will thank you.
