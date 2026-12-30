# Skill Lab: ruflo

**Does installing [ruflo](https://github.com/ruvnet/ruflo), a multi-agent orchestration harness
for Claude Code, build a better app than plain Claude Code?**

Part of [Claude Skill Lab](https://github.com/skava31/claude-skill-lab), which tests published
Claude Code skills in controlled A/B runs.

| with ruflo | plain Claude Code |
|---|---|
| ![with-skill](screenshots/with-skill.png) | ![without-skill](screenshots/without-skill.png) |

## Result

**Verdict: skill helped.** ruflo's build was more robust and better tested. The plain build had
more features, a better data layer, and took fewer tokens.

| | with ruflo | plain Claude Code |
|---|---|---|
| AI judge score (weighted, /10) | **8.1** | 7.0 |
| Human rating (Yay / Nay) | Yay | Yay |
| Time | 6m42s | 5m38s (1.2x faster) |
| Tokens (total / output) | 2.77M / 53k | 1.22M / 37k (2.3x fewer) |
| Tests (run by the judge) | 63 / 63 pass | 18 / 18 pass |
| Survives a malformed URL | yes (404) | **no, the server crashes** |
| Rejects impossible date `2026-02-31` | yes (400) | no (201) |
| Data layer | JSON file, atomic writes | SQLite, transactions, foreign keys |
| Product features | board, search, filters, comments | adds members, owners, hours, activity feed |

Both arms ran Opus 5.5 on the same prompt: **"Build me a project management system"**. The
with-skill arm was also told to use ruflo's full workflow, and the control arm was told not to
use any skills. Full prompts: [experiment.md](experiment.md).

## The divergence moment

Before writing any code, ruflo had the lead agent **write an API contract** and save it. It then
started two sub-agents in parallel: a coder that owned `src/`, and a tester that owned `tests/`
and worked **from the contract, not from the code**. The tester wrote failure-path tests (bad
URLs, impossible dates, oversized bodies) that the plain build never had. The plain build has
the same kind of URL decoding with no error handling, and one bad request takes the whole
server down (`arms/without-skill/src/server.js:77`).

## How the two builds differ

- **Robustness:** ruflo wraps URL decoding and returns 404
  (`arms/with-skill/src/app.js:178-182`), validates dates against the real calendar
  (`arms/with-skill/src/validate.js:22-27`) and returns 413 for oversized bodies. The plain build
  crashes on a malformed URL, relies on `Date.parse` (`arms/without-skill/src/db.js:88-95`) and
  cuts the connection instead of answering 413.
- **Structure:** ruflo splits the code into `validate` / `store` / `app` / `server` with a route
  table. The plain build splits it into `db` / `server` / `seed`, with validation and storage
  mixed in one 392-line `db.js`.
- **Data:** the plain build's SQLite store (transactions, foreign keys, cascades, task ordering)
  is stronger than ruflo's JSON file.
- **Tests:** 63 tests across validation, store and HTTP for ruflo, against 18 for the plain build.
  The plain build's tests missed all three defects above.
- **UI:** the plain build is more polished and has more features.

Scores per criterion, live checks and the full learnings: [judging.md](judging.md). Short
write-up: [VERDICT.md](VERDICT.md).

## Run it yourself

Each arm is a standalone Node app with no dependencies.

```bash
cd arms/with-skill && npm test && npm start      # Node 20+, http://localhost:3001
```

```bash
cd arms/without-skill && npm test && npm start   # Node 22.5+ (built-in SQLite), http://localhost:3002
```

To reproduce the with-skill setup, install ruflo at the version tested, in an empty folder:
`npx ruflo@3.88.1 init` (source reviewed at commit
[`781dc15`](https://github.com/ruvnet/ruflo/tree/781dc157bfb073dfda00e4631e650a1eb00362fc)).
The installer also writes to global config, so read [experiment.md](experiment.md) first.

## What's in this repo

- `arms/with-skill/`, `arms/without-skill/`: the code each session wrote, plus its own
  `RUN-SUMMARY.md`. ruflo's installed files (about 260: agents, skills, hooks, its CLAUDE.md) are
  not included; get them from the ruflo repo.
- [experiment.md](experiment.md): setup, prompts, install audit, isolation steps.
- [judging.md](judging.md): measurements, scores, code differences, learnings.
- [VERDICT.md](VERDICT.md): hypothesis, result, surprises, learnings.

## Limits

One run per arm, so this is not a distribution. The judge is a model and could see which arm was
which. Drag-and-drop and dialogs weren't clicked through by the judge. ruflo ran in a
local-only configuration, with its global plugin marketplace and statusline removed (details in
experiment.md).

---

My own code and write-ups are MIT licensed. ruflo is MIT licensed by its authors and is not
redistributed here.
