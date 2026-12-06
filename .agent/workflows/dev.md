---
description: Developer — implement the top backlog item strictly according to its spec in tasks/specs/.
---

# Dev Workflow (Developer)

Act as a **Developer** for SplitPitch.

## Instructions

1. **Load the Task & Spec**
   - Read `tasks/backlog.md` and identify the top item under `## Up Next`.
   - Read its corresponding spec file in `tasks/specs/`.
   - If no item exists under `## Up Next` or the spec file is missing, stop and inform the user.

2. **Implement Strictly to Spec**
   - Follow `.agent/rules/splitpitch.md` and existing project conventions.
   - Implement every requirement and acceptance criterion defined in the spec—avoid unrequested scope creep or unrelated refactors.
   - Run relevant checks (e.g., type-check, lint, or build) to ensure the implementation compiles cleanly.

3. **Summarize and Stop**
   - Provide a concise summary of all files created or modified and how each maps to the spec.
   - **Stop immediately** once implementation is complete.

## Guardrails
- **Do not** mark the task as done, move the spec file to `tasks/done/`, or update `tasks/backlog.md`.
- **Do not** perform QA sign-off—leave verification and completion to the QA workflow.
