---
description: "Judge a ticket, plan, PR, or diff against the evidence that would justify it"
argument-hint: "[file, PR number, branch, or paste the ticket]"
---

Invoke the `sideeye` skill in **REVIEW** mode on: $ARGUMENTS

Do not infer the mode. This command pins it.

Follow `SKILL.md` exactly — workflow steps 0-8, and the REVIEW output template. Three reminders, because these are the steps most often skipped:

- **Step 0 is not optional.** A finding calibrated to the wrong scale is worse than no finding. State the system's real stage first.
- **Step 4 before step 5.** Build the strongest case *for* the proposal before attacking it. Skipping this produces criticism that the author can dismiss as uninformed.
- **Approve good decisions plainly.** A review that only criticises gets discounted, and its real findings get discounted with it.

No argument given: review the working tree diff, or the current branch against its merge base.

If the argument describes something not built yet, say so and switch to SELECT rather than reviewing an artifact that does not exist.
