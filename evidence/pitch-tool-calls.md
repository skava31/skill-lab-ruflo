# Pitch run: tool calls per agent

Counted from the Claude Code transcripts of the two pitch sessions (`tool_use` blocks).
"ruflo" = calls to the `claude-flow` MCP server. Lab bookkeeping (task list, summary box) is left out.

## Session 1 (swarm review, claim 3)

| Agent | Did | Tool calls | ruflo calls | ruflo tools used |
|---|---|---|---|---|
| Lead (main session) | Planned, ran the ruflo steps, wrote the tests | 51 | 33 | `agent_list` 1, `agent_spawn` 3, `agent_terminate` 3, `analyze_file-risk` 3, `guidance_brain` 1, `hive-mind_consensus` 4, `hive-mind_init` 1, `hive-mind_join` 6, `hive-mind_shutdown` 2, `hive-mind_status` 1, `hooks_post-task` 1, `hooks_pre-task` 1, `hooks_route` 1, `memory_search` 2, `memory_store` 1, `swarm_init` 1, `swarm_shutdown` 1 |
| Sub-agent: Security/frontend risk auditor | Read-only review | 10 | 3 | `hive-mind_consensus` 2, `memory_store` 1 |
| Sub-agent: Backend risk reviewer | Read-only review | 7 | 2 | `hive-mind_consensus` 1, `memory_store` 1 |

## Session 2 (fix, claim 4)

| Agent | Did | Tool calls | ruflo calls | ruflo tools used |
|---|---|---|---|---|
| Lead (main session) | Planned, ran the ruflo steps, edited files | 41 | 27 | `agent_spawn` 2, `agent_terminate` 2, `guidance_brain` 1, `hive-mind_consensus` 8, `hive-mind_init` 1, `hive-mind_join` 3, `hive-mind_shutdown` 2, `hooks_post-task` 1, `hooks_pre-task` 1, `hooks_route` 1, `memory_search` 1, `memory_store` 2, `swarm_init` 1, `swarm_shutdown` 1 |
| Sub-agent: Security audit for worst bug | Read-only review | 4 | 1 | `memory_store` 1 |
| Sub-agent: Code review for worst bug | Read-only review | 5 | 1 | `memory_store` 1 |

## What came back in session 2

Before its first ruflo call, session 2 listed the repo and read `src/server.js`, `src/db.js` and `test/server.test.js`. That file has a "known bugs" block from session 1 with the crash inputs and line numbers.
Its first `memory_search` (query: "server crash bug malformed URL decodeURIComponent riskiest module") then returned session 1's pattern `risk-review/node-http-static-crash`, the auditor's findings and the approved consensus proposal. The session said it treated them as unverified and reproduced the crash itself.

## Check by the judge

- `npm test` with session 2's fix: 30 tests, 29 pass, 0 fail, 1 todo (the separate 413 bug).
- `node --test test/server.test.js` with the original `src/server.js`: the 3 new crash tests fail.
