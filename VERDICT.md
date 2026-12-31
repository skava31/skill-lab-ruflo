# What I learned testing ruflo

**Ruflo made the app sturdier, and almost all of that came from one habit.**

- I asked two Claude Code sessions to "build me a project management system". One used ruflo,
  the other was vanilla Claude Code.
- Ruflo's build scored 8.1 out of 10 and the vanilla one 7.0. I'd ship either.
- Its pitch is mostly real, from a separate run with the claims written down first.
- Worth it? Steal the habit, because the spec-first habit won the head-to-head and doesn't need
  ruflo to work.
- The charts, screenshots and code differences are in the [README](README.md). This page is
  about what I expected, what surprised me and what I'm keeping.

## What I expected

**A multi-agent harness should help with a vague, multi-part request, at a price.**

- Ruflo splits work into a plan and parallel agents, which sounded right for "build me a
  project management system".
- I also expected overhead. Ruflo's own docs say not to use it for simple tasks.

## What happened

**I was right about the overhead, and wrong about where the benefit would show up.**

- I expected a bigger or better-planned product. Instead, the vanilla build had more features:
  team members, hour tracking, an activity feed and a real database.
- Ruflo's benefit showed up in correctness. Its build handled every bad request I sent, and the
  vanilla build crashed on one malformed URL and saved a task due on February 31.
- The price was 2.3 times the tokens and about a minute more.

## What surprised me

**Most of ruflo didn't matter. One small part mattered a lot.**

- The habit that made the difference was simple: write the API spec first, then have a separate
  agent write tests from it while another writes the code.
- Ruflo's memory, model routing and agent bookkeeping added nothing I could see on a first,
  one-off build. Its routing even suggested a cheaper model, which the session ignored.
- Setting it up was the hard part. The installer changed my global Claude Code and Codex
  settings, its hooks write to my home folder on every start, and its tool server needs a warm
  package cache to connect in time.
- In one pilot run the tool server timed out, and the session quietly built without ruflo,
  saying so only at the very end.
- Ruflo's own summary said its helper agents ran on a smaller model. The session logs show they
  didn't, which is why I never take a run's self-report at face value.

## Hype or real?

**Mostly real, once I asked for its swarm directly.**

- In the head-to-head build, the agents that wrote and tested the code never used ruflo. In a
  separate pitch run, with ruflo's own example task, every review agent stored its findings in
  ruflo's memory and a ruflo vote picked the module.
- That swarm is bookkeeping around Claude Code's own sub-agents: `agent_spawn` runs nothing, and
  the lead cast most of the votes. A second session did get the first one's findings back, but it
  had already found the bug in the repo.
- The install had fewer agents and skills than advertised. Full evidence: [claims.md](claims.md).

## Worth copying

**Five habits I'm adding to my own prompts, none of which need ruflo.**

- Write the API spec before any code: routes, fields and the errors each one returns.
  - Why: the coder and the tester build against the same thing, so the tests check what the
    app should do.
- Have a separate tester agent work from the spec, in parallel with the coder.
  - Why: it thinks about what should go wrong. That gave 63 tests against 18, and ruflo's build
    had none of the three bugs the vanilla build shipped.
- Give each parallel agent its own files.
  - Why: two agents never edit the same file, so nothing conflicts.
- Make the lead re-run the build and tests before saying it's done.
  - Why: agents' own reports aren't always right.
- End with a quick pass of bad input: malformed URLs, oversized bodies, impossible dates.
  - Why: it's cheap, and it's exactly where the vanilla build failed.

## Not worth copying

**The harness itself is too heavy for this size of task.**

- Installing a tool that writes outside the project folder.
  - Why: it breaks isolation, and every change has to be found and undone by hand.
- Roughly 260 extra files, a 240-line instructions file and 400 tools.
  - Why: that's a lot of context and setup for a small app.
- Memory, model routing and agent ledgers for one-off builds.
  - Why: they did nothing visible here. They might pay off over many runs, which this test
    didn't measure.
- Letting a session carry on quietly when its tools fail.
  - Why: you think you tested the skill when you didn't. The session should stop and say so.
- Paying 2.3 times the tokens by default.
  - Why: the one habit that helped should need far fewer tokens on its own, though I haven't
    measured that yet. The best version is probably vanilla Claude Code plus that habit.
