---
description: "Pick the patterns worth using for something not built yet, and record what to reject"
argument-hint: "[what you are about to build]"
---

Invoke the `sideeye` skill in **SELECT** mode on: $ARGUMENTS

Do not infer the mode. This command pins it.

Follow `SKILL.md` exactly — workflow steps 0-3, then 6-8, and the SELECT output template. Two reminders, because these are the steps most often skipped:

- **Step 0 is not optional.** State traffic, clients, teams, SLO, on-call, and blast radius before naming a single pattern. `Unknown` is a valid answer and lowers confidence; it is not permission to assume enterprise scale.
- **Fill in "Rejected, and what would change it."** A rejection with its missing evidence named is the deliverable, not the leftover.

If the argument turns out to describe something already built, say so and switch to REVIEW rather than forcing a selection.
