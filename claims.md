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

## Author's response

None yet.
