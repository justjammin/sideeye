<p align="center">
  <img src="https://raw.githubusercontent.com/justjammin/sideeye/main/assets/sideeye-1a-wordmark.png" alt="sideeye — a judgmental skill that looks to see if what you're implementing looks good." width="820">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/sideeye"><img alt="npm" src="https://img.shields.io/npm/v/sideeye?style=flat-square&color=E8A33D&labelColor=141414"></a>
  <a href="#two-modes"><img alt="modes: SELECT and REVIEW" src="https://img.shields.io/badge/modes-SELECT%20%7C%20REVIEW-E8A33D?style=flat-square&labelColor=141414"></a>
  <a href="#catalog"><img alt="60 pattern cards" src="https://img.shields.io/badge/catalog-60%20cards-E8A33D?style=flat-square&labelColor=141414"></a>
  <a href="#build-and-validate"><img alt="12 validation gates" src="https://img.shields.io/badge/gates-12%20passing-E8A33D?style=flat-square&labelColor=141414"></a>
  <a href="#install"><img alt="Claude Code and Codex" src="https://img.shields.io/badge/runs%20on-Claude%20Code%20%C2%B7%20Codex-E8A33D?style=flat-square&labelColor=141414"></a>
</p>

# Sideeye

Sideeye is a skill for Claude Code and Codex. It decides which architecture, backend, and API patterns are worth using — and which are worth rejecting — the way a skeptical staff engineer does. When the evidence does not justify the complexity, it names the smaller design that meets the same acceptance criteria.

It is not contrarian for sport. It ranks blockers above trade-offs, backs each criticism with evidence, and approves sound work plainly.

## Two modes

One catalog, two directions of travel. Every card carries both `Pressure` (what selects a pattern) and `Reject when` (what disqualifies it), so the same 60 cards answer both questions.

| | **SELECT** | **REVIEW** |
|---|---|---|
| When | Nothing built yet | An artifact exists |
| Asks | *Which pattern does my pressure select?* | *Does the observed pressure justify this choice?* |
| Sounds like | "Do I need a queue here?", "What API shape?", "Should this be one service or three?" | A ticket, plan, PR, diff, or incident |
| Returns | Recommendation, candidates, rejections, build order | Verdict, findings, candidates, better ticket |

Mixed input — a plan with undesigned gaps — runs REVIEW on what exists and SELECT on the gaps, and says which findings came from which.

Both modes start at **Step 0: calibrate**. State the system's real stage — traffic, clients, teams, SLO, on-call, blast radius — before judging anything. Most patterns in the catalog require pressure that a prototype or internal tool does not have, and skipping this step is the most common way the skill produces confident, useless advice. `Unknown` is a valid answer; it lowers confidence rather than licensing an assumption of enterprise scale.

## How it works

Every run reads the judge protocol. Everything else loads on demand — including the coverage index, which is provenance rather than routing and is only needed when reconciling a pattern name against its source.

Routing selects catalogs from the artifact in REVIEW mode, and from the stated intent in SELECT mode. Only matching catalogs load:

| Signal in the artifact (REVIEW) | Signal in the intent (SELECT) | Catalog loaded |
|---|---|---|
| Gateway, BFF, service discovery, dependency timeout, circuit breaker, bulkhead, ports and adapters | "many clients", "calling a flaky service", "one entry point", "swap implementations" | `architecture-resilience` |
| Dual write, message delivery, inbox/outbox, saga, CQRS, event sourcing, snapshot, queue, backpressure, soft delete | "must not double-charge", "background job", "audit history", "what was true last March" | `data-messaging` |
| Sidecar, mesh, monolith migration, config service, failover, sharding, blue-green, cache, legacy boundary | "scale out", "split the monolith", "ship without downtime", "survive a node dying" | `infrastructure-delivery` |
| Class or interface refactor, SOLID, construction, wrappers, behavioral patterns | "too many optional settings", "several algorithms for one job", "wrap a third-party API" | `object-design` |
| Logs, metrics, traces, health probes, incidents, SLOs, alerts, dashboards | "how will I debug this", "what should I measure", "when should it page me" | `observability-operations` |

A database write plus an event publish routes to data/messaging and pulls `transactional-outbox` and `inbox-pattern`. An approve button that must not charge twice routes to the same catalog and pulls `inbox-pattern` — same cards, no artifact required. An OOP refactor loads object design and nothing else.

With the catalog loaded, REVIEW runs eight adversarial passes: goal, correctness, failure, data, boundary, operability, change, and simplicity. Each pass asks one question: what input makes this wrong, what happens when the dependency is slow, which signal detects the failure, what can disappear.

## Rejections are a deliverable

A rejection is recorded, not skipped. Each one names the specific missing evidence — "no measured contention", "one client", "zero instance churn" — plus the trigger that would flip it.

This matters because a reader can tell the difference between a pattern skipped by accident and one rejected on stated grounds, and only the second reads as judgment. In a repo that keeps ADRs, a rejected ADR ranks equal to an accepted one. *"We didn't need it"* is a shrug, not a record.

Pattern candidates are judged, not assumed. A named pattern is a candidate, not a verdict. Each card carries pressure, valid use, rejection conditions, failure modes, required evidence, adversarial questions, a simpler default, tests, operations, and an ELI5. Verdicts are `Apply`, `Reject`, or `Investigate`.

Before anything is accepted, the proposal is compared against doing less: deletion, direct code, an existing platform capability, and the best credible alternative.

## Evidence over taste

Findings are ranked from an evidence ladder. Reproduced behavior and production measurements beat executed code paths, which beat configuration and documented guarantees, which beat ticket claims, which beat reviewer intuition.

Missing evidence produces `Investigate`, not an invented defect. Confidence drops and the finding stays where it is. The review does not invent scale, requirements, or failure modes it cannot point at.

## Guarantee guardrails

Six claims get corrected on sight, because each is routinely stated without its preconditions.

- Exactly-once delivery: outbox, inbox, and broker transactions have bounded scopes. Relays and consumers still have to handle duplicates.
- Safe retries: a timeout does not prove the side effect did not happen. Retry idempotent operations only, with limits, backoff, and jitter.
- Seamless failover: detection and promotion are not zero downtime or zero data loss. State RTO, RPO, fencing, and failback.
- Compliant soft delete: hidden rows are not erasure and do not by themselves satisfy privacy or retention law.
- Consistent distributed cache: replication, invalidation, eviction, and failover return stale data and lose acknowledged writes.
- Guaranteed rollback: rolling back code does not reverse incompatible schemas, external effects, or data the new version wrote.

## Output

SELECT returns a decision and the rejections that shaped it:

```markdown
## Calibration
Traffic, clients, teams, SLO, on-call, blast radius. `Unknown` where unknown

## Recommendation
The smallest thing that meets the need

## Pattern candidates
| Pressure observed | Candidate | Verdict | Evidence | Risk if applied | Simpler alternative |

## Rejected, and what would change it
| Candidate | Rejected because (missing evidence) | Would revisit if |

## Build order
Now, deferred, permanently out

## Verification
The test, measurement, or threshold that proves the choice was right

## Confidence
High | Medium | Low: reason

## Explain like I'm 5
```

REVIEW returns a verdict against the artifact:

```markdown
## Verdict
Approve | Approve with changes | Request changes | Reject approach

## Calibration
Traffic, clients, teams, SLO, on-call, blast radius. `Unknown` where unknown

## Ticket reality
Intended outcome, acceptance criteria, evidence inspected, assumptions and open questions

## Findings
### [blocker | high | medium | low | note] Short finding
Impact, trigger, evidence, better approach

## Pattern candidates
| Signal | Candidate | Verdict | Evidence | Risk | Simpler alternative |

## Better ticket
Scope, implementation, verification, rollback or forward recovery

## Confidence
High | Medium | Low, with the reason

## Explain like I'm 5
Two to five sentences, plain analogy
```

When a review turns up nothing, it says so, then lists residual risks and testing gaps.

## Catalog

- 69 source occurrences preserved in the coverage index
- 60 canonical concepts across five domains: 7 architecture/resilience, 11 data/messaging, 9 infrastructure/delivery, 18 object design, 15 observability/operations
- 9 concepts appear in more than one source carousel and normalize to a single canonical ID
- Six covers, three CTA slides, and three closing slides are excluded as non-pattern content

## Install

```bash
npx sideeye install            # ~/.claude/skills/sideeye
npx sideeye install project    # ./.claude/skills/sideeye
npx sideeye install codex      # $CODEX_HOME/skills, else ~/.codex/skills
npx sideeye install <path>     # anywhere you name
```

The installer copies `SKILL.md` and `references/` together, because a skill installed without `references/` loads nothing. It replaces `references/` wholesale — the catalogs are generated, and a stale card still loads — but leaves any other file in that directory alone, so notes you keep beside the skill survive a reinstall.

Manual install works too: the same `skills/sideeye` directory serves both hosts.

- **Claude Code** — add this repo as a local plugin, or copy `skills/sideeye` into `~/.claude/skills/sideeye`. For a single project, `.claude/skills/sideeye`.
- **Codex** — add through the local plugin workflow, or copy `skills/sideeye` into a discovered skills directory. The Codex manifest ships a `defaultPrompt`.

The npm tarball carries the skill, both plugin manifests, and the CLI, so one install covers every surface.

## Invoke

In a host, describe the work. The skill routes on what you say — no command needed.

```text
Use Sideeye to judge this ticket and diff.        → REVIEW
Do I need a queue here, or is that overkill?      → SELECT
```

Installed as a plugin, two commands pin the mode instead of inferring it:

```text
/sideeye:select  a webhook receiver that must not process an event twice
/sideeye:review  #482
```

Both are deliberately thin. They name the mode, point at `SKILL.md`, and re-state only the steps most often skipped — Step 0 calibration, and filling in the rejections. They do not restate the workflow, so they cannot drift from it.

### The reviewer subagent

`sideeye-reviewer` runs a REVIEW in its own context and returns only the findings. Use it when a change spans enough files that reading them would crowd the main conversation — roughly 10+ files or 500+ changed lines.

It is read-only by construction: no write tools. A reviewer that can edit is a different job, and one that quietly fixes what it finds destroys the review.

Hand it the calibration. Traffic, clients, teams, SLO, on-call, blast radius — the agent uses what it is given, and if it has to infer any of it, it says which parts and lowers its confidence. It never substitutes a default silently, because a prototype judged by production standards produces findings that are confidently wrong.

For a small diff, or for choosing patterns before anything exists, run the skill inline. The subagent isolates noisy reads; it is not a second opinion.

From a terminal, to see where a request routes before spending a turn on it:

```bash
$ npx sideeye route "the approve button must not double-charge"
mode        SELECT
catalogs    data-messaging
candidates  inbox-pattern
```

A request that matches nothing says so, which is itself an answer:

```bash
$ npx sideeye route "what colour should the login button be"
mode        UNKNOWN
catalogs    (none matched)
```

## Use the router as a library

```js
import { routeTicket } from "sideeye";

routeTicket("a dependency timeout exhausts request workers");
// { mode: "REVIEW", domains: ["architecture-resilience"],
//   candidates: ["circuit-breaker", "bulkhead"], verdicts: {...} }
```

The full card set is importable as JSON at `sideeye/catalog`.

## Repository layout

```text
skills/sideeye/SKILL.md              modes, routing rules, workflow, output contracts
skills/sideeye/references/           judge protocol, coverage index, 5 domain catalogs, diagrams, source notes
scripts/catalog-data.mjs             the 60 cards and 69 occurrences (the only place to edit card prose)
scripts/build-catalog.mjs            generates the domain catalogs, coverage index, and catalog.json
scripts/routing.mjs                  artifact and intent terms, domain and candidate routing, mode detection
scripts/validate.mjs                 12 validation gates
tests/routing-fixtures.json          routing cases asserted by the gates
commands/select.md commands/review.md  slash commands that pin the mode
agents/sideeye-reviewer.md           read-only REVIEW subagent for large diffs
bin/sideeye.mjs                      CLI: install, route, where
.claude-plugin/ .codex-plugin/       host manifests, versioned in lockstep with package.json
```

Everything under `skills/sideeye/references/` is generated. Edit `scripts/catalog-data.mjs` and rebuild. Direct edits to the catalogs are overwritten on the next build.

## Build and validate

```bash
node scripts/build-catalog.mjs
node scripts/validate.mjs
```

Ten gates run: catalog counts, coverage mapping, non-pattern exclusions, judge card completeness, generated catalog structure, markdown link resolution, Mermaid fence balance, both plugin manifests, routing fixtures, and a prose and URL audit of the shipped skill.

To check a packaged archive against the working tree, hashing every entry and rejecting `.DS_Store`:

```bash
node scripts/validate.mjs --archive path/to/sideeye.zip
```
