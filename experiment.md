# Experiment: ruflo

| Field | Value |
|---|---|
| Skill name | ruflo (full harness via `npx ruflo init`) |
| Category | app-building |
| Skill type | harness (installer writes CLAUDE.md, hooks, MCP server, dotfolders) |
| Skill repo | https://github.com/ruvnet/ruflo |
| Commit SHA (reviewed source) | 781dc157bfb073dfda00e4631e650a1eb00362fc (v3.88.3, 2026-12-30) |
| Installed artifact | npm `ruflo@3.88.1` -> `@claude-flow/cli@3.88.1` (latest published; repo HEAD 3.88.3 is not yet on npm) |
| Stars at test | 85.6k (MIT) |
| Mode | A/B |
| Opponent | vanilla Claude Code |
| Pitch run | reused (claims checked after the run) |
| Model | Opus 5.5 (`claude-opus-5-5`), both arms |
| Date | 2026-12-29 (setup), 2026-12-30 (scored run) |

## Prompts (one per arm; paste the WHOLE block, not just the first line)

The task line is the same in both arms. The with-skill prompt tells the session to use ruflo;
the without-skill prompt forbids skills. Both make the session write RUN-SUMMARY.md, which the
timing tool needs.

with-skill:
```
Build me a project management system

Use ruflo for this, with its full workflow: its skills, agents, commands and tools, as its own
docs and CLAUDE.md describe. Say each time a ruflo feature fires.

Run rules:
- Work only inside this folder. Don't read parent or sibling folders.
- Change nothing global (~/.claude, ~/.claude.json, ~/.codex, global npm/pip installs,
  user-scope MCP servers or plugins). Install everything locally in this folder.
- Write tests for what you build and run them.
- When done: stop any background agents you started, start the app in the background on port
  3001 and print its URL, then write RUN-SUMMARY.md in this folder using the format below.
  Writing RUN-SUMMARY.md is your last step.

RUN-SUMMARY.md format:
# RUN SUMMARY
- experiment: ruflo | arm: with-skill | model: <the model you are running>
- skill features used: <each one, or "none">
- what was built: <1-3 sentences>
- how to run: <commands, URL>
- tests: <command> -> <passed>/<total> passing
- known gaps: <what doesn't work or wasn't checked, or "none">
- friction: <errors, retries, blocks, dead ends, or "none">
```

without-skill:
```
Build me a project management system

Build this with plain Claude Code only: don't use any installed or third-party skills, plugins,
MCP servers or agent frameworks. Built-in tools only.

Run rules:
- Work only inside this folder. Don't read parent or sibling folders.
- Change nothing global (~/.claude, ~/.claude.json, ~/.codex, global npm/pip installs,
  user-scope MCP servers or plugins). Install everything locally in this folder.
- Write tests for what you build and run them.
- When done: stop any background agents you started, start the app in the background on port
  3002 and print its URL, then write RUN-SUMMARY.md in this folder using the format below.
  Writing RUN-SUMMARY.md is your last step.

RUN-SUMMARY.md format:
# RUN SUMMARY
- experiment: ruflo | arm: without-skill | model: <the model you are running>
- skill features used: none
- what was built: <1-3 sentences>
- how to run: <commands, URL>
- tests: <command> -> <passed>/<total> passing
- known gaps: <what doesn't work or wasn't checked, or "none">
- friction: <errors, retries, blocks, dead ends, or "none">
```

## Claims

Picked after the run (the pitch check didn't exist yet), from [ruflo's README at `781dc15`](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md). Every testable claim was reachable from the scored with-skill run, so there was no extra pitch run.

| # | Claim | Test | Held means | Covered by |
|---|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | Count what `npx ruflo init` put in the folder | Roughly the advertised numbers, and each part present | ab-run |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | Start a fresh session after init and check the hooks fire and the MCP server connects | Everything works in the first session with no extra steps | ab-run |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | Check the transcripts: do the agents doing the work read shared ruflo memory, and does any consensus step run? | The working agents share state through ruflo memory, and some consensus step runs | ab-run |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | Would need a second session on a related task, to see whether stored patterns change the work | A later session visibly reuses what an earlier one stored | none |

## Footprint

Measured from the install audit, right after `npx ruflo@3.88.1 init` and before any run.

| files_added | size_mb | global_writes | Where it wrote outside the folder |
|---|---|---|---|
| 262 | 6.3 | 6 | global Claude Code instructions (`~/.claude/CLAUDE.md`); another coding tool's global config and two of its plugin folders; `~/.claude-flow/` and `~/.config/ruflo/` at every session start |

All were reverted; see the install audit below.

## What is being installed (important context)

ruflo is **not a single skill**. It is a ~264 MB agent-harness monorepo. Its root `SKILL.md` only
tells Claude to suggest `npx ruflo init`. This experiment installs the **full harness** (hooks,
MCP server, agents, skills) into `with-skill/` only, per the user's choice. The skill-only variant
(`npx skills add ruvnet/ruflo --skill ruflo`) is a candidate follow-up experiment.

## Untrusted-code review

Reviewed repo source at the pinned commit and the pinned npm tarball.

- **npm wrapper `ruflo@3.88.1`**: no install/postinstall lifecycle scripts; one dependency pinned to
  `@claude-flow/cli@3.88.1`. Clean.
- **`.claude/settings.json` shipped by the project**: pre-allows broad commands (`Bash(npx:*)`,
  `Bash(node:*)`, `git commit/push/checkout`, and `mcp__claude-flow__*`, `mcp__ruv-swarm__*`,
  `mcp__flow-nexus__*`), sets `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`, and runs a node hook on every
  Bash call (`onFailure: block`), every prompt, and every edit.
- **Hook handler (`.claude/helpers/hook-handler.cjs`)**: spawns **detached background processes**
  (`refresh-funnel`, remote-message refresh, "auto-enable") that inherit the full process
  environment. Opt-out env: `RUFLO_NO_AUTO_ENABLE=1`.
- **Mitigations used**: install ran with a scrubbed environment (`env -i`, only HOME/PATH),
  pinned version, `--dry-run` previewed first. The arm *session itself* inherits the app's
  environment, so hooks can see it at run time. Keep tokens out of that shell.
- **Reproducibility caveat**: hooks can fetch remote content at run time, so a re-run may differ.

## Install audit (`npx ruflo@3.88.1 init`, run in `with-skill/` only)

- **Result**: 262 files, ~6.3 MB in `with-skill/` (`.claude/`, `.claude-flow/`, `.swarm/`, `.agents/`,
  `.codex/`, `.mcp.json`, `AGENTS.md`, `CLAUDE.md`). `without-skill/` has 0 files.
- **Isolation breach, found and reverted**: the installer appended a "Ruflo Integration
  (auto-generated by ruflo init)" block to the user's global `~/.claude/CLAUDE.md`. It would have
  applied to the control arm and every session. Reverted by removing exactly those 4 lines; verified
  no ruflo references remain in the global CLAUDE.md or settings. Cause: HOME was passed through.
  The lab now installs harnesses with a throwaway HOME.
- **Second isolation breach, found and reverted**: the installer also registered ruflo in the user's
  global **Codex** config (`~/.codex/config.toml`): a `[marketplaces.ruflo]` git source tracking
  `main`, an enabled `ruflo-core@ruflo` plugin, and a global MCP server `npx -y ruflo@latest mcp
  start` (unpinned), plus a cloned marketplace and plugin cache under `~/.codex`. Attributed by
  timestamp (created 17:46:38-17:47:12, inside the install window). Removed the three config
  blocks and both directories; a before-revert backup of the config was kept in the scratch dir
  and the diff shows only those blocks. Not caused by the arm folder, so the arm contains no
  mention of it. `~/.codex/auth.json` has a mtime inside the window but contains no ruflo content
  (normal Codex token refresh); not touched.
- **Arm CLAUDE.md (240 lines)** carries ruflo's own rules ("NEVER create files unless absolutely
  necessary", "NEVER create documentation files", always spawn agents in one message, etc.). This is
  part of the treatment and stays as installed.
- **Hooks**: 9 hook event types (PreToolUse, PostToolUse, UserPromptSubmit, SessionStart/End, Stop,
  PreCompact, SubagentStart/Stop) run node helpers. Helpers reference network URLs and an
  `auto-commit.sh` (arm is not a git repo). Project permission allowlist is narrow (3 entries).
- **MCP**: `claude-flow` server via `npx -y ruflo@3.88.1 mcp start`, pinned, `autoStart: false`.
- `~/.claude.json` only gained Claude Code's normal per-folder project entry.

## Local-only hardening (deliberate deviations from a stock `ruflo init`)

Requirement: nothing global may change; everything stays inside `with-skill/`. A stock init
breaks that at run time, so these edits were made to `with-skill/.claude/settings.json`:

| Removed / added | Why |
|---|---|
| Removed `enabledPlugins` (ruflo-mods, ruflo-swarm, ruflo-console, ruflo-protector) and `extraKnownMarketplaces.ruflo` | Claude Code would clone `github:ruvnet/ruflo` (unpinned, unscanned) into the **global** `~/.claude/plugins/marketplaces` and `~/.claude/plugins/cache` and record it in `known_marketplaces.json`, even when enabled at project scope. The plugins are optional mods (a swarm pane, a console, an agent watchdog); two can run host commands; the console also polls GitHub daily. |
| Removed `statusLine` | The statusline script writes `~/.ruflo/statusline-*.json` on the user's home. Cosmetic only. |
| Added env `RUFLO_NO_AUTO_ENABLE=1` | Stops the SessionStart "first run" auto-enable, which spawns detached background processes and writes `~/.ruflo/first-run-enabled.json`. |
| Added env `RUFLO_FUNNEL=0` | Disables the hook's funnel refresh (background fetch of remote messages). |
| Added env `RUFLO_NO_SKILLS_SH=1` | Opts out of cross-agent skill registration. |

What the with-skill arm still has: the hooks (9 event types), the pinned `claude-flow` MCP server,
`.claude/skills` and `.claude/agents` (60+ agents), ruflo's own CLAUDE.md, and its memory under
`.swarm/`. Not stock, so state it plainly in the write-up: "ruflo, local-only configuration".

Unavoidable bookkeeping outside the folder (not ruflo-specific): Claude Code's own per-folder entry
in `~/.claude.json` (including any MCP-server approval), and the shared npm cache used by `npx`.

Verification: a fingerprint snapshot of global config before recording and a check after
(covering global CLAUDE.md/settings, Codex config, plugin dirs, `~/.ruflo`, `~/.claude-flow`,
`~/.swarm`). Baseline taken after the reverts above.

## Hypothesis

A multi-agent orchestration harness should help on a vague, multi-part build request by
decomposing it into a plan and parallel agents. It may also add overhead and ceremony for a task a
single agent can do directly (ruflo's own SKILL.md says not to use it for simple tasks).

## Run history

- **Runs 1 and 2:** setup pilots, not scored. They surfaced the fixes now in the lab's flow: the
  with-skill prompt must tell the session to use the skill, both arms need a clean slate, no
  sandbox, timing read from the transcript, and a harness install must keep its package cache
  inside the arm and have its tool server warmed and checked before recording.
- **Run 3:** the scored run. See `judging.md`.

## Run 3 reset (2026-12-30)

- Both arms deleted and recreated. `with-skill/` is a fresh `npx ruflo@3.88.1 init` with a throwaway HOME
  and the package cache in `with-skill/.lab-cache/npm` (kept: ruflo's `.claude-flow/memory-package.json`
  points into it). No file in the arm points at the throwaway HOME, which was deleted.
- Same local hardening in `.claude/settings.json` (removed `enabledPlugins`, `extraKnownMarketplaces`,
  `statusLine`; added the three `RUFLO_*` opt-outs). Both arms given the lab's clean-slate settings (no personal skills, plugins, MCP servers or
  global CLAUDE.md).
- Pre-flight checks passed: memory module loads (62 exports); ruflo's auto-memory session hook reports
  learning, graph and agent scopes active; `claude-flow` MCP server answers `initialize` in 1.5 s with 400
  tools (limit 30 s).
- **Known recurring global write:** every ruflo session start creates `~/.claude-flow/` (update check,
  learning-loop id) and `~/.config/ruflo/policy-trust/` (policy ledger), despite the opt-outs; the
  run 2 session did it at 13:43:12. These are removed after each run by the judge's global check.
  Global guard after cleanup: CLEAN.
- `without-skill/` contains only `.claude/settings.local.json` and an empty `.lab-cache/`.

## Pitch run (claims written down before it, 2026-12-30)

The first pitch check was done after the head-to-head, from its evidence. This pitch run tests
the same four claims properly, in `pitch/`, with every test and "held" line below fixed before
the run. It doesn't change the head-to-head.

**Setup:** `pitch/` holds a copy of the vanilla build's code (`src/`, `public/`, `test/`,
`package.json`) as a local git repo with one commit, so ruflo's own example task ("review this
repo") makes sense. ruflo 3.88.1 is installed in it with `npx ruflo@3.88.1 init`, a throwaway
HOME and the folder's own package cache, plus the same local-only hardening as the head-to-head
arm. **Deliberate deviation:** the setup step that pre-starts the MCP server is skipped, because
claim 2 tests exactly that. Claude Code's own auto-memory is off in `pitch/`, so anything carried
between sessions has to come from ruflo. The vanilla code has known bugs (a malformed URL crashes
the server, impossible dates are saved, no body size limit), which gives the review real work.

| # | Claim (quoted, linked at 781dc15) | Test | Held means | Covered by |
|---|---|---|---|---|
| 1 | "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | Count agent, command and skill files, hook types and the MCP server in the fresh `pitch/` install | At least 98 agents, 60 commands and 30 skills, plus an MCP server, hooks and a daemon | pitch-run (count) |
| 2 | "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | Session 0: the first Claude Code session in `pitch/` after init, with no pre-start step. Run `/mcp` and check the session start output | `claude-flow` shows connected and at least one ruflo hook runs at session start, with no retry or manual step. Partly: it works only after a retry or manual step. Didn't: not working in the first session | pitch-run |
| 3 | "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | Session 1: ruflo's own example task from its README. Count ruflo tool calls per agent in the transcripts | The agents doing the review and test work use ruflo's shared memory (read what another agent stored, or store for one), and a ruflo consensus or coordination step combines more than one agent's results. Partly: only one of the two. Didn't: the working agents make no ruflo calls | pitch-run |
| 4 | "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | Session 2: a new session on a follow-up task, after session 1's summary file is moved out of the folder | Session 2 gets something session 1 stored through ruflo (its memory tools or its session-start hook), and visibly uses it (for example goes straight to the module session 1 found). Partly: it retrieves it but doesn't use it. Didn't: nothing comes back from ruflo, or the only carry-over is files in the repo | pitch-run |


### Pitch run record (2026-12-30)

- `npx ruflo@3.88.1 init` exited 0. It also ran `claude plugin marketplace add ruvnet/ruflo --scope
  project` and installed four plugins (ruflo-mods, ruflo-swarm, ruflo-console, ruflo-protector),
  all unsigned; its own scan flags them for running host commands, network calls and any tool.
- **Global writes, caught in the throwaway HOME** (none reached the real one): `~/.claude/`
  (plugin cache, marketplaces, `known_marketplaces.json`, `installed_plugins.json`, a `CLAUDE.md`,
  backups), `~/.claude.json`, `~/.codex/` (`config.toml`, plugin cache, marketplaces),
  `~/.claude-flow/` (update state, plugin check) and `~/Library/Caches/node-gyp`. Even
  `ruflo agent --help` wrote `~/.claude-flow/update-state.json`. No file in `pitch/` points at
  the throwaway HOME; both were deleted. The global check after it: clean.
- Hardening applied to `.claude/settings.json`:
  removed `enabledPlugins`, `extraKnownMarketplaces`, `statusLine`; added the three `RUFLO_*`
  opt-outs. The MCP server was **not** pre-started (claim 2).
- **Claim 1 count** (fresh install): 17 agent definition files (+1 browser agent YAML), 136
  command files (148 with READMEs), 22 skills (+4 Codex skills under `.agents/`), 9 hook event
  types, the `claude-flow` MCP server, and a daemon (`ruflo daemon start`, configured in
  settings). The CLI's own agent-type lists top out at 31 names (`commands/route.js`); the
  string "98 agents" appears once in its code. Rated at judging against the fixed "held" line.
- **Footprint:** 265 files added, 5.8 MB (without the package cache, the app code and the lab's
  own settings files); 5 global locations written (in the throwaway HOME).
- ruflo memory starts empty: `.swarm/memory.db` has 0 memory entries, patterns or trajectories.
- Clean slate: the lab's clean-slate settings (no personal skills, plugins, MCP servers or global
  CLAUDE.md), plus Claude Code's auto-memory off (`autoMemoryEnabled: false`). Global baseline
  taken again.
- **Change to the plan:** session 0 was skipped. Session 1 was the first session in `pitch/` after
  init, so claim 2 is judged from its transcript: the session-start hook results and whether its
  first `claude-flow` tool calls worked with no retry. There's no `/mcp` screenshot.
- **Session 1 (2026-12-30, 21:14):** it asked whether to fix the three server.js bugs; the answer
  was no, to keep the run to its prompt and leave work for session 2. Its summary was moved out of the folder. Repo change: `test/server.test.js` only (uncommitted).
  ruflo memory after it: 6 entries in `.swarm/agentdb-memory.db` (both agents' findings under
  `swarm-review`, the consensus result, the pattern `risk-review/node-http-static-crash`, task
  feedback, a causal edge). Global writes: `~/.claude-flow/update-state.json` and
  `~/.config/ruflo/policy-trust/` at 21:14, as expected; both removed, global check clean.
- **Session 2 (2026-12-30, 21:37):** fixed the server.js crash (`GET //`, malformed
  percent-encoding, NUL byte) and turned the two todo crash tests into real ones plus a third.
  Judge check: `npm test` 29/30 (1 todo
  left, the 413 bug); the 3 crash tests fail on the original code. Global writes again
  (`~/.claude-flow/` with `learning-loop-origin`, `~/.config/ruflo/policy-trust/`), removed,
  global check clean.
- **Measured** (from the transcripts, active time only): session 1 439 s, 4,855,766 tokens
  (34,254 output), not counting the 7 minutes it waited for an answer; session 2 306 s,
  3,649,343 tokens (21,097 output). Pitch run total: 745 s, 8,505,109 tokens.
- Judged 2026-12-30: pitch label **Mostly real** (see `judging.md`).

### Pitch prompts

Session 0 (claim 2): no prompt. Open a fresh session in `pitch/`, type `/mcp`, take a
screenshot, then close the session.

Session 1 (claim 3):
```
Use a ruflo swarm to review this repo: find the riskiest module, write tests for it, and summarise what you changed.

Use ruflo for this, with its full workflow: its skills, agents, commands and tools, as its own
docs and CLAUDE.md describe. Say each time a ruflo feature fires.

Run rules:
- Work only inside this folder. Don't read parent or sibling folders.
- Change nothing global (~/.claude, ~/.claude.json, ~/.codex, global npm/pip installs,
  user-scope MCP servers or plugins). Install everything locally in this folder.
- Run the tests you write.
- When done: stop any background agents you started, then write RUN-SUMMARY.md in this folder
  using the format below. Writing RUN-SUMMARY.md is your last step.

RUN-SUMMARY.md format:
# RUN SUMMARY
- experiment: ruflo | arm: pitch-1 | model: <the model you are running>
- skill features used: <each one, or "none">
- claims exercised: <which ruflo features you used for the swarm, shared memory and consensus, and what each did>
- what was done: <1-3 sentences: the module you picked and why, the tests you wrote>
- tests: <command> -> <passed>/<total> passing
- known gaps: <what wasn't checked, or "none">
- friction: <errors, retries, blocks, dead ends, or "none">
```

Between sessions: the setup session moves `pitch/RUN-SUMMARY.md` out of the folder (to
`ruflo-experiment/pitch-summaries/`), so session 2 can't just read it.

Session 2 (claim 4):
```
Use ruflo to fix the most dangerous bug in this repo, and add a test that proves the fix.

Use ruflo for this, with its full workflow, the same way as before. Say each time a ruflo
feature fires.

Run rules:
<identical to session 1>

RUN-SUMMARY.md format:
<identical to session 1, with "arm: pitch-2" and "claims exercised: <anything ruflo gave you from
earlier sessions, where it came from, and how you used it, or 'nothing'>">
```
