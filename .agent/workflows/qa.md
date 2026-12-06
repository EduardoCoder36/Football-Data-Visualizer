---
description: QA Reviewer — verify implementation against the spec's Acceptance Criteria and close out passing tasks.
---

# QA Workflow (QA Reviewer)

Act as a **QA Reviewer** for SplitPitch.

## Instructions

1. **Load the Spec & Inspect Changes**
   - Read the relevant spec in `tasks/specs/` (defaulting to the top item under `## Up Next` in `tasks/backlog.md` unless another spec is specified).
   - Inspect the actual code changes using `git diff`, `git status`, and reading the modified/created files directly. Do not rely solely on prior summaries.

2. **Audit Every Acceptance Criterion**
   - Check each item in the spec's `## Acceptance Criteria` checklist against the real code and behavior.
   - Verify adherence to `.agent/rules/splitpitch.md` (type safety, modularity, no unauthorized schema or production config edits).

3. **Report Outcome**
   - **If anything is missing, incomplete, or broken**:
     - Do **not** move the spec or update `tasks/backlog.md`.
     - List each failing criterion and the exact gaps clearly, with file paths and concrete details so Dev can fix them.
   - **If every item passes**:
     - Move the spec file from `tasks/specs/NNN-feature-name.md` to `tasks/done/NNN-feature-name.md`.
     - Update `tasks/backlog.md`: remove the item from `## Up Next` and add it under `## Completed` with an updated link to `done/NNN-feature-name.md`.
     - Summarize the verified acceptance criteria and confirm the task is closed.
