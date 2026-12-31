# Pitch check: ruflo

**Mostly real: asked to use its swarm, ruflo's memory and consensus worked, but they wrap Claude Code's own sub-agents.**

- Two claims held, two held partly, out of 4 testable claims.
- The claims, their tests and what counts as "held" were [published before the run](https://github.com/skava31/skill-lab-ruflo/commit/bcb621c9816ce5022563f83af07b266ee9f6c8d4), quoted word for word from [ruflo's README at `781dc15`](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md).
- The pitch run was two fresh sessions in their own folder, on a copy of the vanilla build's code. Tool calls per agent are in [evidence/pitch-tool-calls.md](evidence/pitch-tool-calls.md).
- This replaces a first check done after the head-to-head, which said Mostly hype ([below](#first-check-after-the-head-to-head-superseded)). The head-to-head result doesn't change.

| # | Claim | Held means | Result | Evidence |
|---|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | At least 98 agents, 60 commands and 30 skills, plus an MCP server, hooks and a daemon | ⚠️ Partly | The fresh install has 136 command files, 9 hook types, the MCP server and a daemon, but 17 agent definition files and 22 skills, not 98 and 30. The CLI's own agent-type lists top out at 31 names. |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | `claude-flow` connected and at least one ruflo hook runs at session start, with no retry or manual step | ✅ Held | In the first session after init, with no pre-start step, both session-start hooks ran and the first `claude-flow` calls worked with no retry. Outside the claim: init also writes to global Claude Code and Codex config. |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | The working agents use ruflo's shared memory, and a ruflo consensus step combines more than one agent's results | ✅ Held | All 4 review sub-agents stored their findings in ruflo memory, and the lead read them back. A ruflo quorum vote combined two agents' verdicts ("server.js is riskiest", approved 2-0). But `agent_spawn` only registers a record, so the work ran in Claude Code's own sub-agents, the lead cast 3 of the 4 votes for them, and the vote needed three workarounds. |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | Session 2 gets something session 1 stored through ruflo and visibly uses it | ⚠️ Partly | Session 2's memory search brought back session 1's findings, vote and stored pattern. But it had already read the bug list session 1 left in `test/server.test.js`, its search words came from that file, and it treated the memory as unverified. |

The second session also did its job: it fixed the crash and added three tests that fail on the
old code and pass on the fix (`npm test` 29 of 30, the one left is a separate todo). The two
sessions took 745 s and 8.5M tokens.

## How the label is worked out

Held counts 1, partly 0.5, didn't 0, averaged over testable claims only. 0.9 or more is Real,
0.7 Mostly real, 0.4 Mixed, 0.2 Mostly hype, below that Hype. Here that's (0.5 + 1 + 1 + 0.5) / 4
= 0.75, so Mostly real.

## How the pitch run was set up

**Setup:** `pitch/` holds a copy of the vanilla build's code (`src/`, `public/`, `test/`,
`package.json`) as a local git repo with one commit, so ruflo's own example task ("review this
repo") makes sense. ruflo 3.88.1 is installed in it with `npx ruflo@3.88.1 init`, a throwaway
HOME and the folder's own package cache, plus the same local-only hardening as the head-to-head
arm. **Deliberate deviation:** the setup step that pre-starts the MCP server is skipped, because
claim 2 tests exactly that. Claude Code's own auto-memory is off in `pitch/`, so anything carried
between sessions has to come from ruflo. The vanilla code has known bugs (a malformed URL crashes
the server, impossible dates are saved, no body size limit), which gives the review real work.

Two changes from the published plan, both noted before judging:

- Session 0 (a `/mcp` check) was skipped. Session 1 was the first session after init, so claim 2
  was rated from its session-start output and first tool calls instead.
- Session 1 asked to fix the bugs it found. The answer was no, to keep it to its task and leave
  work for session 2.

This run predates the lab's one-prompt rule. Since 2026-12-31 every test is one prompt per
session, at most 3 sessions per experiment, and a pitch run is a single session. A claim like
claim 4 is now checked inside that session (one step stores through the skill, a later step must
get it back), or marked out of scope. Here, session 1's tests pointed session 2 at the bug before
it asked ruflo, which is why claim 4 is only partly.

## First check (after the head-to-head, superseded)

Claims picked after the run, from the scored with-skill run's evidence, before the lab ran pitch
runs. Label then: Mostly hype (0.33, 3 testable claims). The swarm claim failed there because the
build's sub-agents made no ruflo calls ([tally](evidence/tool-calls.md)); in that run nobody told
them to.

| # | Claim | Test | Held means | Result | Evidence |
|---|---|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | Count what `npx ruflo init` put in the folder | Roughly the advertised numbers, and each part present | ⚠️ Partly | The install had 148 command files, 9 hook types and the MCP server, but 17 agent definition files and 22 skills, not 98 and 30. I installed 3.88.1 and the README is from 3.88.3, and the README may count agent types the CLI can spawn rather than files. |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | Start a fresh session after init and check the hooks fire and the MCP server connects | Everything works in the first session with no extra steps | ⚠️ Partly | In the scored run the hooks fired and the MCP server connected, but only after I pre-downloaded the server: in an earlier pilot it timed out on first start. Init also wrote to global config outside the project, which I reverted. |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | Check the transcripts: do the agents doing the work read shared ruflo memory, and does any consensus step run? | The working agents share state through ruflo memory, and some consensus step runs | ❌ Didn't hold | The two sub-agents that wrote and tested the code made zero ruflo tool calls ([tally](evidence/tool-calls.md)); the API contract reached the tester through its prompt. ruflo's `agent_spawn` entries were records only, and no consensus step ran. |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | Would need a second session on a related task, to see whether stored patterns change the work | A later session visibly reuses what an earlier one stored | ➖ Couldn't test | One fresh run can't show it. `memory_search` found no earlier pattern and the run stored one, but no later session used it. |

## Author's response

None yet.
