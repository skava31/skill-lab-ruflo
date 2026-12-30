# Verdict: ruflo

## Hypothesis

A multi-agent orchestration harness should help on a vague, multi-part build request by splitting
it into a plan and parallel agents. It may also add overhead for a task one agent can do
directly. ruflo's own skill file says not to use it for simple tasks.

## Result

**Skill helped**, on quality: the AI judge scored it 8.1 against 7.0 for plain Claude Code, and
both builds got a human Yay. The gain came from robustness and tests, not features:

- ruflo's build survived every bad input the judge sent. The plain build crashed on one
  malformed URL and accepted February 31.
- ruflo's build had 63 tests, including failure paths. The plain build had 18, and they missed
  all three defects.
- The plain build had more features (members, owners, hours, an activity feed), a stronger
  SQLite data layer and a more polished UI.
- ruflo used 2.3x the tokens and 1.2x the time.

## What surprised us

- **The win came from one habit, not from the whole harness.** Contract first, then a tester
  agent working from the contract, produced most of the difference. Memory, learning, model
  routing and the agent ledger added nothing visible on a one-off build.
- **Setup was the hard part.** The installer wrote to global Claude Code and Codex config. Its
  hooks write two home folders on every session start. Its tool server needs a warm package
  cache to connect in time. In a pilot run it timed out, and the session quietly built without
  ruflo, saying so only at the end.
- **The self-report was wrong.** ruflo's summary said its sub-agents ran on Sonnet. The
  transcripts show Opus, which is why the judge checks claims instead of reading them.
- **The control arm built the better product.** Asked the same vague question, plain Claude
  Code spent its effort on features and ruflo spent it on correctness.

## Learnings

### Worth adding to our own flow

| Practice | Why it worked | How we'd use it |
|---|---|---|
| Write the API contract before coding | Coder and tester build against one spec | Make a short contract (routes, fields, errors) step one of any app build |
| A separate tester agent, in parallel, working from the contract | Tests check behaviour and failure paths, not the implementation | Spawn a dedicated tester sub-agent for builds where quality matters |
| Each parallel agent owns its own files | No edit conflicts | Name file ownership in every multi-agent prompt |
| The lead re-runs the build and tests before finishing | Agent reports aren't taken on trust | Always verify sub-agent claims before reporting done |
| Validation in one module, with real calendar checks | Fewer edge cases slip through | Keep boundary validation in one place and test it directly |
| A final robustness pass | Cheap last check | End with malformed URLs, oversized bodies and invalid dates |

### Not worth adding

| What happened | Why it hurt | Decision |
|---|---|---|
| The installer and hooks write global config and home folders | Breaks project isolation and needs cleanup after every run | Don't adopt the harness; take its patterns as prompts |
| About 260 files, a 240-line CLAUDE.md, 400 tools | Heavy context and setup for a small app | Not worth it for small builds |
| A tool server that times out on a cold cache and fails silently | A session can quietly skip the skill | If a skill's tools fail, stop and say so |
| Memory, routing and ledger features | No effect on a first, one-off run | Skip them for one-off builds |
| 2.3x the tokens, 1.2x the time | Agent-loop overhead | Use contract-plus-tester only when quality matters more than speed |
| A thinner product than the plain build | Effort went to process, not features | Keep the plain flow's scope; add the tester habit on top |
