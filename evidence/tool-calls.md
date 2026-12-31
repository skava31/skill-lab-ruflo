# Tool calls per agent in the scored ruflo run

Counted from the session transcripts of the with-skill run (run 3), one row per tool. These are
the counts behind claim 3 in [claims.md](../claims.md). Desktop-app housekeeping tools (task list,
tool search) are left out.

## Main session (the orchestrator)

| Tool | Calls |
|---|---|
| ruflo `guidance_brain` | 1 |
| ruflo `memory_search` | 1 |
| ruflo `hooks_route` | 1 |
| ruflo `swarm_init` | 1 |
| ruflo `hooks_pre-task` | 1 |
| ruflo `memory_store` | 2 |
| ruflo `agent_spawn` | 2 |
| ruflo `hooks_post-task` | 1 |
| ruflo `agent_terminate` | 2 |
| ruflo `swarm_shutdown` | 1 |
| Claude Code `Agent` (starts a sub-agent) | 2 |
| Bash | 11 |
| Write | 1 |

## The two sub-agents that did the work

| Sub-agent | Bash | Write | Any ruflo tool |
|---|---|---|---|
| Coder (wrote src/ and public/) | 3 | 8 | 0 |
| Tester (wrote tests/) | 6 | 3 | 0 |

The API contract was saved with `memory_store`, but neither sub-agent read it from ruflo's memory.
It reached them in the prompt the main session wrote when it started them.
