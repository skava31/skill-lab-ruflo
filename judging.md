# Judging: ruflo, run 3 (2026-12-30)

Judge: a separate Claude Code session that did not build either arm. Rubric: the app-building rubric in the hub's [METHODOLOGY.md](https://github.com/skava31/claude-skill-lab/blob/main/METHODOLOGY.md). Both arms ran
Opus 5.5; with-skill's sub-agents also ran Opus (its RUN-SUMMARY says
Sonnet, which is wrong). Prompt: the full per-arm blocks from `experiment.md`.

## Measured (from the session transcripts, run prompt to end of turn)

| | with-skill | without-skill | ratio |
|---|---|---|---|
| Duration | 402 s | 338 s | 1.19x |
| Tokens total | 2,768,421 | 1,217,108 | 2.27x |
| Output tokens | 53,303 | 37,162 | 1.43x |
| Tests (judge ran them) | 63/63 pass | 18/18 pass | |
| Code + tests | 1,955 lines | 1,425 lines | |

## What ruflo did

It really ran this time: `guidance_brain`, `memory_search` (no prior pattern), `hooks_route`,
`swarm_init`, `hooks_pre-task`, an API contract saved to ruflo memory, `agent_spawn` (ledger
records), two Claude Code sub-agents in parallel (coder; tester working from the contract),
`security scan` (0 issues), `hooks_post-task`, pattern saved to memory, agents and swarm shut
down. The agent split and the contract-first tester produced most of the difference below.

## Judge's live checks (same requests to both running apps)

| Check | with-skill | without-skill |
|---|---|---|
| Malformed URL `/%E0%A4%A` | 404, keeps running | **server process crashes** (`URIError` at `src/server.js:77`); every later request fails |
| Impossible date `2026-02-31` | 400 | **accepted (201)** |
| 2 MB body | 413 | connection cut, no 413 |
| Bad JSON / array body / wrong method / unknown id / path traversal | 400 / 400 / 405 / 404 / 404 | 400 / 400 / 405 / 404 / 403 |
| Script-like text in a title | stored as text; UI renders with DOM APIs only | stored as text; UI escapes it |

## Scores (0-10 per criterion, weighted)

| Criterion (weight) | with-skill | without-skill |
|---|---|---|
| Works end to end (25%) | 8 — all flows work; fewer features | 6.5 — richest feature set, but one bad URL takes the whole app down |
| Code structure (15%) | 8 — validate / store / app / server split, route table; a ruflo scan file left inside `src/` | 7.5 — clean db / server / seed split; `db.js` mixes validation and storage (392 lines) |
| Correctness and data safety (15%) | 7.5 — atomic write-then-rename JSON file; single process; a corrupt file stops startup | 8 — SQLite with transactions, foreign keys, cascades, indexes, dense reordering |
| Input validation and security (10%) | 9 — strict field checks incl. real calendar dates, 413, safe URL decoding, nosniff | 6 — good field checks and parameterised SQL, but the crash, impossible dates and no 413 |
| Tests (20%) | 9 — 63 tests across validation, store and HTTP, incl. failure paths | 6 — 18 tests (13 store, 5 HTTP); missed all three defects above |
| UI and UX (10%) | 7 — clean, functional board, search, filters, comments | 8.5 — more polished: members, owners, hours, activity feed, status filter |
| Process (5%) | 8 — full ruflo loop, parallel agents, small test-script fix | 8 — direct and fast, one test-script fix |
| **ai_rating** | **8.1** | **7.0** |

## Human rating

| | with-skill | without-skill |
|---|---|---|
| Yay / Nay | **Yay** | **Yay** |
| Note | The pre-existing workflow helped drive a better implementation but it wasn't as feature rich as the without-skill implementation. It definitely was much more robust and handled edge cases. | UI looked more polished, and a prompt about the tasks would have fixed it. |

The human call agrees with the AI scores: both builds are shippable, ruflo's is more robust and
the plain one is more feature-rich.

## Top code differences

1. `arms/without-skill/src/server.js:77` calls `decodeURIComponent` outside any error handler: one
   malformed URL crashes the server. `arms/with-skill/src/app.js:178-182` wraps the same call and returns 404.
2. `arms/with-skill/src/validate.js:22-27` checks dates against the real calendar;
   `arms/without-skill/src/db.js:88-95` relies on `Date.parse`, which lets 2026-02-31 through.
3. Data layer: `arms/without-skill/src/db.js` (SQLite, transactions, foreign keys, task ordering) is the
   stronger store; `arms/with-skill/src/store.js` is an in-memory JSON file with atomic writes.

## Verdict

**skill helped** — biggest reason: ruflo's contract-first tester agent produced 63 tests and a
build with no robustness defects, while the plain build crashes on a single malformed URL. The
plain build has the richer product and data layer, and the ruflo build used 2.3x the tokens
and 1.2x the time.

Screenshots: `screenshots/with-skill.png`, `screenshots/without-skill.png`.
Not verified by the judge: drag-and-drop and the dialogs were not clicked through (the browser
preview tool was unavailable); screenshots show both boards rendering live data.

## Pitch check

Rated on the pitch run in `pitch/` (2026-12-30), against claims, tests and "held" lines published
before it ran ([commit bcb621c](https://github.com/skava31/skill-lab-ruflo/commit/bcb621c9816ce5022563f83af07b266ee9f6c8d4)).
Evidence: `evidence/pitch-tool-calls.md` (tool calls per agent from both transcripts).

| # | Claim | Result | Evidence |
|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | ⚠️ Partly | The fresh install has 136 command files, 9 hook types, the MCP server and a daemon, but 17 agent definition files and 22 skills, not 98 and 30. The CLI's own agent-type lists top out at 31 names. |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | ✅ Held | Session 1 was the first session after init, with no pre-start step. Both session-start hooks ran, and its first `claude-flow` calls (`guidance_brain`, `memory_search`, `hooks_route`) worked with no retry. Outside the claim: init also writes to global Claude Code and Codex config (caught in a throwaway HOME here). |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | ✅ Held | In both sessions each working sub-agent stored its findings in ruflo memory (`memory_store`, 4 of 4 agents), and the lead read them back. A ruflo quorum vote (`hive-mind_consensus`) combined two agents' verdicts: "server.js is riskiest", approved 2-0. Caveats: `agent_spawn` only registers a record, so the work ran in Claude Code's own sub-agents; one of the two votes in session 1, and both in session 2, were cast by the lead for the agents; the vote needed workarounds (`hive-mind_join` by id, a re-proposal, a forced shutdown). |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | ⚠️ Partly | Session 2's `memory_search` brought back session 1's findings, its consensus result and its stored pattern. But session 2 had already read the bug list in `test/server.test.js` (left in the repo by session 1) before it searched; its search words came from that file, and it said it treated the memory as unverified. Retrieved, not visibly used. |

**Pitch label: Mostly real** (score 0.75: two held, two partly, out of 4 testable claims).

Session 2 did its job: it fixed the crash (three inputs: `GET //`, malformed percent-encoding, a
NUL byte) and its three new tests fail on the original `server.js` and pass on the fix. Checked by
the judge: `npm test` 29/30 passing, the one left is a separate todo (413 reply).

**What changed from the first pitch check:** that one was done after the head-to-head, from its
evidence, and gave Mostly hype (0.33). There, the sub-agents made no ruflo calls and claim 4
couldn't be tested. Asked to use ruflo's swarm directly, the sub-agents did use its memory and the
lead ran its consensus, and a second session got the memory back. The head-to-head verdict
doesn't change.

<details><summary>First pitch check (after the head-to-head, superseded)</summary>

Claims picked after the run, rated against the scored with-skill run (`docs/rubrics/claims.md`).

| # | Claim | Result | Evidence |
|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | ⚠️ Partly | The install had 148 command files, 9 hook types and the MCP server, but 17 agent definition files and 22 skills, not 98 and 30. I installed 3.88.1 and the README is from 3.88.3, and the README may count agent types the CLI can spawn rather than files. |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | ⚠️ Partly | In the scored run the hooks fired and the MCP server connected, but only after I pre-downloaded the server: in an earlier pilot it timed out on first start. Init also wrote to global config outside the project, which I reverted. |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | ❌ Didn't hold | The two sub-agents that wrote and tested the code made zero ruflo tool calls; the API contract reached the tester through its prompt. ruflo's `agent_spawn` entries were records only, and no consensus step ran. |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | ➖ Couldn't test | One fresh run can't show it. `memory_search` found no earlier pattern and the run stored one, but no later session used it. |

**Pitch label: Mostly hype** (score 0.33: two partly, one didn't hold, out of 3 testable claims; one couldn't be tested).

</details>

## Worth it?

**Steal the habit.** The spec-first habit (write the API contract, then have a separate agent
test against it) won the head-to-head, and Claude Code's own sub-agents carried it out. The pitch
run shows ruflo's swarm features do work when asked for (Mostly real), but they are coordination
records around Claude Code's own sub-agents, and a review plus one fix took 745 s and 8.5M tokens.
With a heavy footprint (262 files, global writes on every session start), installing ruflo isn't
worth it for a build like this; its memory hand-off between sessions is the part worth copying.

## Learnings from this skill test

### Things ruflo did better (worth including in our flow)

| What ruflo did | Why it worked | How to bring it into our flow |
|---|---|---|
| Wrote the API contract first and saved it before any code | Coder and tester built against the same spec, so the tests checked behaviour, not the implementation | Ask for a short contract (routes, fields, errors) as step one of any app build |
| Ran a separate tester agent in parallel with the coder | The tester wrote 63 tests, including failure cases; it found the `npm test` bug before the end | Spawn a dedicated tester sub-agent that works from the contract, not from the code |
| Gave each agent its own files (coder: `src/`, tester: `tests/`) | No edit conflicts between parallel agents | Name file ownership in every multi-agent prompt |
| The lead ("integration owner") re-ran the build and tests itself before finishing | Agent reports weren't taken on trust | Always make the lead verify agents' claims before reporting done |
| Kept validation in its own module, with real calendar-date checks | Fewer edge cases slipped through than in the control arm | Put boundary validation in one module and test it directly |
| Finished with a security scan | Cheap last check | Add a final robustness pass: malformed URLs, oversized bodies, invalid dates |
| Pitch run: each review agent stored its findings in a shared store, and the next session found them with one search | A second session could pick up where the first stopped | End multi-agent work with a short findings file, keyed by task, that the next session reads first |
| Pitch run: two reviewers worked without the lead's hypothesis, then a vote settled the pick | Both found the same crash on their own, which made the pick more credible | For "find the worst bug" tasks, ask two independent sub-agents and compare before acting |

### Things ruflo did worse (not worth adding to our flow)

| What happened | Why it hurt | Decision |
|---|---|---|
| The install writes outside the folder: global `CLAUDE.md`, Codex config, plugin marketplaces, and two home folders on every session start | Breaks the "nothing global" rule; needs a throwaway-HOME install and cleanup after every run | Don't adopt the harness; take its patterns as prompts instead |
| Heavy footprint: about 260 files, a 240-line `CLAUDE.md`, 400 MCP tools | A lot of context and setup for a small app | Not worth it for small builds |
| Fragile setup: the tool server timed out on a cold cache, and the memory module broke when its cache path moved | In a pilot run it silently fell back to working without ruflo and only said so at the very end | If a skill's tools fail, the session must stop and say so, not fall back quietly |
| Memory and learning added nothing on a first run (empty store); `agent_spawn` entries were bookkeeping only; its Haiku routing advice was ignored | Ceremony without effect for a one-off task | Skip memory, routing and ledger features for one-off builds |
| Used 2.3x the tokens and 1.2x the time | Overhead of the agent loop | Use the contract-plus-tester pattern only when quality matters more than speed |
| Thinner product: no team members, task ordering or activity feed, and a JSON file instead of a database | The control arm built the richer app | Keep the plain flow's product scope; add the tester pattern on top |
| Left a scan file inside `src/` and misreported the agents' model in its summary | Self-reports can't be trusted | Keep judge verification; never score from RUN-SUMMARY.md alone |
| Pitch run: `agent_spawn` runs nothing, `analyze_file-risk` ranks files by size only, and the consensus vote needed three workarounds (join by id, re-propose, forced shutdown) | The real review came from Claude Code's sub-agents; the vote was mostly cast by the lead | Skip ruflo's spawn, risk score and vote; use plain sub-agents |
| Pitch run: 745 s and 8.5M tokens for a review, tests and one fix | Heavy for a 1,300-line repo | Not worth it for small repos |
| Lab design: session 1 left its bug list in `test/server.test.js`, so session 2 found the bug from the repo before it asked ruflo | Claim 4 could only be rated Partly, not cleanly | Since 2026-12-31: one prompt per session and a single pitch session; a learning claim is checked inside it, or marked out of scope |
