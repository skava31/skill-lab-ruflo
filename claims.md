# Pitch check: ruflo

**Mostly hype: none of the 3 testable claims fully held up in my test.**

- Claims come from [ruflo's README at `781dc15`](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md), quoted word for word.
- Picked after the run, from the existing run's evidence. The pitch check didn't exist when I ran this test, so the claims weren't written down in advance.
- Evidence came from the scored with-skill run: the installed files, the session transcripts and the code.
- ruflo still built the sturdier app in the [head-to-head](README.md). This page only asks whether it does what its README says.

| # | Claim | Test | Held means | Result | Evidence |
|---|---|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | Count what `npx ruflo init` put in the folder | Roughly the advertised numbers, and each part present | ⚠️ Partly | The install had 148 command files, 9 hook types and the MCP server, but 17 agent definition files and 22 skills, not 98 and 30. I installed 3.88.1 and the README is from 3.88.3, and the README may count agent types the CLI can spawn rather than files. |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | Start a fresh session after init and check the hooks fire and the MCP server connects | Everything works in the first session with no extra steps | ⚠️ Partly | In the scored run the hooks fired and the MCP server connected, but only after I pre-downloaded the server: in an earlier pilot it timed out on first start. Init also wrote to global config outside the project, which I reverted. |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | Check the transcripts: do the agents doing the work read shared ruflo memory, and does any consensus step run? | The working agents share state through ruflo memory, and some consensus step runs | ❌ Didn't hold | The two sub-agents that wrote and tested the code made zero ruflo tool calls ([tally](evidence/tool-calls.md)); the API contract reached the tester through its prompt. ruflo's `agent_spawn` entries were records only, and no consensus step ran. |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | Would need a second session on a related task, to see whether stored patterns change the work | A later session visibly reuses what an earlier one stored | ➖ Couldn't test | One fresh run can't show it. `memory_search` found no earlier pattern and the run stored one, but no later session used it. |

Evidence for the ❌ is in this repo: the tool-call tally in
[evidence/tool-calls.md](evidence/tool-calls.md).

## How the label is worked out

Held counts 1, partly 0.5, didn't 0, averaged over testable claims only. 0.9 or more is Real,
0.7 Mostly real, 0.4 Mixed, 0.2 Mostly hype, below that Hype. Here that's (0.5 + 0.5 + 0) / 3 =
0.33, so Mostly hype. Claim 4 couldn't be tested in one run, so it doesn't count either way.

## Pitch run (written down before it ran)

The table above was checked after the head-to-head. A proper pitch run is next: the same four
claims, each with its test and what counts as "held", fixed here before any session starts.
Results are pending until the run is judged. Full setup and prompts:
[experiment.md](experiment.md#pitch-run-claims-written-down-before-it-2026-12-30).

**Setup:** `pitch/` holds a copy of the vanilla build's code (`src/`, `public/`, `test/`,
`package.json`) as a local git repo with one commit, so ruflo's own example task ("review this
repo") makes sense. ruflo 3.88.1 is installed in it with `npx ruflo@3.88.1 init`, a throwaway
HOME and the folder's own package cache, plus the same local-only hardening as the head-to-head
arm. **Deliberate deviation:** the setup step that pre-starts the MCP server is skipped, because
claim 2 tests exactly that. Claude Code's own auto-memory is off in `pitch/`, so anything carried
between sessions has to come from ruflo. The vanilla code has known bugs (a malformed URL crashes
the server, impossible dates are saved, no body size limit), which gives the review real work.

| # | Claim (quoted, linked at 781dc15) | Test | Held means | Result |
|---|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | Count agent, command and skill files, hook types and the MCP server in the fresh `pitch/` install | At least 98 agents, 60 commands and 30 skills, plus an MCP server, hooks and a daemon | pending |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | Session 0: the first Claude Code session in `pitch/` after init, with no pre-start step. Run `/mcp` and check the session start output | `claude-flow` shows connected and at least one ruflo hook runs at session start, with no retry or manual step. Partly: it works only after a retry or manual step. Didn't: not working in the first session | pending |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | Session 1: ruflo's own example task from its README. Count ruflo tool calls per agent in the transcripts | The agents doing the review and test work use ruflo's shared memory (read what another agent stored, or store for one), and a ruflo consensus or coordination step combines more than one agent's results. Partly: only one of the two. Didn't: the working agents make no ruflo calls | pending |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | Session 2: a new session on a follow-up task, after session 1's summary file is moved out of the folder | Session 2 gets something session 1 stored through ruflo (its memory tools or its session-start hook), and visibly uses it (for example goes straight to the module session 1 found). Partly: it retrieves it but doesn't use it. Didn't: nothing comes back from ruflo, or the only carry-over is files in the repo | pending |

## Author's response

None yet.
