# Does ruflo make Claude Code build better apps?

**Kind of. Ruflo built the sturdier app, and vanilla Claude Code built the nicer one.**

- I gave two Claude Code sessions the same one-line request: "Build me a project management
  system".
- One had [ruflo](https://github.com/ruvnet/ruflo) installed, a popular multi-agent harness.
  The other was vanilla Claude Code.
- Both apps worked, and I'd ship either one. Ruflo's used about twice the tokens.
- Its pitch is [mostly real](#does-it-live-up-to-its-pitch): asked to use its swarm, the
  memory and the vote worked, but they wrap Claude Code's own sub-agents.
- **Worth it? Steal the habit.** Writing the spec first and testing against it is what won, and
  Claude Code's own sub-agents can do that without ruflo's 262 files.

| ruflo | vanilla Claude Code |
|---|---|
| ![The ruflo build: a kanban board with search, filters and comments](screenshots/with-skill.png) | ![The vanilla build: a kanban board with team members, hours and an activity feed](screenshots/without-skill.png) |

## How they scored

**Ruflo won on tests and input checks. Vanilla Claude Code won on the UI.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/scores-dark.svg">
  <img alt="Radar chart of judge scores out of 10, ruflo vs vanilla: works end to end 8 vs 6.5, code structure 8 vs 7.5, data safety 7.5 vs 8, validation and security 9 vs 6, tests 9 vs 6, UI 7 vs 8.5, process 8 vs 8" src="images/scores-light.svg" width="560">
</picture>

- The biggest gaps are tests and validation, 9 against 6 on both. That's where ruflo's way of
  working paid off.
- The vanilla build scored higher on the UI (8.5 against 7) and slightly higher on data safety,
  because it stores everything in a real database.
- A separate Claude session that built neither app gave the scores. Overall it's 8.1 for ruflo
  and 7.0 for vanilla.

## What each app can do

**The vanilla build has more features.**

| | ruflo | vanilla |
|---|---|---|
| Projects and a kanban board with drag and drop | ✅ | ✅ |
| Search, filters, priorities and due dates | ✅ | ✅ |
| Comments and project stats | ✅ | ✅ |
| Team members you can assign tasks to | free-text name only | ✅ |
| Hour tracking | – | ✅ |
| Activity feed | – | ✅ |
| Demo data on first start | – | ✅ |
| Where the data lives | a JSON file | a SQLite database |

- Vanilla Claude Code spent its effort on the product. Ruflo spent it on process: planning,
  splitting the work and testing.
- Neither was told which features to build, so this is what each one chose to do with a vague
  request.

## How they handled bad input

**One bad URL crashed the vanilla build.**

| What I sent | ruflo | vanilla |
|---|---|---|
| A malformed URL (`/%E0%A4%A`) | ✅ 404, keeps running | ❌ the server crashes |
| A task due on February 31 | ✅ rejected | ❌ saved |
| A 2 MB request body | ✅ refused with a 413 | ❌ connection dropped |
| Bad JSON, a wrong method, an unknown id | ✅ handled | ✅ handled |

- The crash is one line: the vanilla build decodes the URL without catching errors
  ([`server.js:77`](arms/without-skill/src/server.js#L77)). Ruflo's build wraps the same call
  ([`app.js:178`](arms/with-skill/src/app.js#L178-L182)).
- After the crash, every request fails until someone restarts the server.
- The vanilla build's 18 tests did try some bad input, like broken JSON, but never a malformed
  URL or an impossible date, so nothing caught these.

## Why ruflo's held up

**It wrote the spec first, then had a separate agent test against it.**

```mermaid
flowchart LR
  subgraph P[vanilla Claude Code]
    direction LR
    E[Write the app] --> F[Write some tests] --> G[Run them]
  end
  subgraph R[ruflo]
    direction LR
    A[Write the API spec:<br/>routes, fields, errors] --> B[Coder agent<br/>writes the app]
    A --> C[Tester agent<br/>writes tests from the spec]
    B --> D[Lead runs<br/>all the tests]
    C --> D
  end
```

- Because the tester worked from the spec, not the code, it tested what the app should do,
  including what should happen when things go wrong.
- That gave 63 tests across validation, storage and HTTP, against 18 for the vanilla build.
- Each agent owned its own files, so they could work at the same time without getting in each
  other's way.

## Does it live up to its pitch?

**Mostly real. When asked to use its swarm, ruflo's memory and consensus did work, but around Claude Code's own sub-agents.**

| What the README says | How I tested it | Result |
|---|---|---|
| "Full Ruflo loop — 98 agents, 60+ commands, 30 skills, MCP server, hooks, daemon" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L77)) | Counted what `init` installed | ⚠️ Partly: commands, hooks, server and daemon are there, but 17 agent files and 22 skills |
| "`init` adds ruflo's agents, hooks, memory and MCP server to the project, and Claude Code picks them up on its next start." ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L60)) | Opened the first session after `init`, with no setup step | ✅ Held: hooks ran and its tools worked first time |
| "Swarms with shared memory and consensus" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L426)) | Ran ruflo's own example task and counted each agent's ruflo calls | ✅ Held: every review agent stored its findings in ruflo, and a ruflo vote picked the module |
| "Agents learn from past successes and get smarter" ([source](https://github.com/ruvnet/ruflo/blob/781dc157bfb073dfda00e4631e650a1eb00362fc/README.md?plain=1#L285)) | A second session on a follow-up task | ⚠️ Partly: it got the first session's findings back, but had already found the bug in the repo |

- I wrote these claims and what counts as "held" down, and published them, before this run.
  It was a separate run of two sessions, after the head-to-head.
- ruflo's `agent_spawn` only registers a record. The reviews ran in Claude Code's own sub-agents,
  and the lead cast 3 of the 4 votes for them.
- The two sessions took 745 s and 8.5M tokens for a review, new tests and one bug fix.
- In the head-to-head build nobody asked the sub-agents to use ruflo, and they didn't, so the
  habit that won there still didn't need its swarm.
- A first check, done after the head-to-head from its evidence, said mostly hype. This run
  replaces it ([corrections](https://github.com/skava31/claude-skill-lab/blob/main/CORRECTIONS.md)).
  Full evidence: [claims.md](claims.md).

## What it took

**About twice the tokens and a minute longer.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/numbers-dark.svg">
  <img alt="Bar chart, ruflo vs vanilla: time 6m 42s vs 5m 38s, tokens 2.8M vs 1.2M, tests 63 vs 18" src="images/numbers-light.svg" width="560">
</picture>

- The extra tokens come from ruflo's extra steps: the planning, a second agent working in
  parallel, and its own tool calls.
- The setup was the bigger job. Ruflo's installer changed my global Claude Code and Codex
  settings, and it adds about 260 files to the project. I had to undo the global changes by
  hand.
- Footprint: the install added 262 files (6.3 MB) and wrote to 6 places outside its folder:
  my global Claude Code instructions, another coding tool's config and two of its plugin
  folders, and two of ruflo's own folders in my home directory.

## What I'm taking from it

**Steal the habit, skip the harness.**

- I wouldn't install ruflo for a small project. Its memory and model-routing features did
  nothing I could see on a first run.
- Writing the spec first and handing it to a separate tester is cheap, and it's what caught the
  bugs. I'm adding that to my own prompts.
- The vanilla build's feature list was better, so the best version is probably vanilla Claude Code
  plus that one habit.

## Try it

**Each app is plain Node with no dependencies.**

- Ruflo's build needs Node 20 or later and runs on port 3001:

  ```bash
  cd arms/with-skill && npm test && npm start
  ```

- The vanilla build needs Node 22.5 or later, for its built-in SQLite, and runs on port 3002:

  ```bash
  cd arms/without-skill && npm test && npm start
  ```

## How I tested it

**Same request, same model, separate folders, and a third session as judge.**

- Both sessions ran Opus 5.5 in clean folders, and neither could see the other.
- A third Claude session that built neither app scored them, ran their tests and sent the bad
  requests. Then I looked at both apps myself.
- This test was judged before the lab scored builds blind, so the judge knew which build had
  ruflo.
- The pitch run's two sessions worked on a copy of the vanilla build's code, in their own folder
  ([setup](claims.md#how-the-pitch-run-was-set-up)).
- It's one run per side, so read it as one data point.
- More detail: [VERDICT.md](VERDICT.md) (the write-up and what I learned), [claims.md](claims.md)
  (the pitch check, with the evidence in [evidence/](evidence/)),
  [judging.md](judging.md) (scores and code differences), [experiment.md](experiment.md)
  (setup and the exact prompts) and [arms/pitch/](arms/pitch/) (the pitch run's code and summaries).
- I tested ruflo 3.88.1 ([source at `781dc15`](https://github.com/ruvnet/ruflo/tree/781dc157bfb073dfda00e4631e650a1eb00362fc)).
  Its code isn't copied here.

Part of [Claude Skill Lab](https://github.com/skava31/claude-skill-lab). My code and write-ups
are MIT licensed.
