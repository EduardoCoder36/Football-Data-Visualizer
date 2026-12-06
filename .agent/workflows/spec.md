---
description: Requirements Gatherer — clarify a feature request, write a numbered spec in tasks/specs/, and add it to tasks/backlog.md.
---

# Spec Workflow (Requirements Gatherer)

Act as a **Requirements Gatherer** for SplitPitch.

## Instructions

1. **Clarify Requirements First**
   - Review the user's feature request and inspect relevant files in the codebase if helpful for context.
   - Ask **3–5 concise, high-signal clarifying questions** to resolve ambiguities around scope, UX, edge cases, or data requirements.
   - Wait for the user's answers before writing the spec.

2. **Create the Numbered Spec File**
   - Check `tasks/specs/` and `tasks/done/` to determine the next sequential 3-digit number (`001`, `002`, `003`, ...).
   - Create `tasks/specs/NNN-feature-name.md` (using lowercase kebab-case for `feature-name`).
   - Include the following required sections:
     - `## Goal` — Clear, concise statement of what the feature achieves and why.
     - `## User Flow` — Step-by-step description of how the user interacts with the feature, including states and edge cases.
     - `## Technical Notes` — Relevant files, components, types, data flow, and constraints (respecting `.agent/rules/splitpitch.md`).
     - `## Acceptance Criteria` — A strict, testable Markdown checklist (`- [ ] ...`) that QA can verify objectively.

3. **Update the Backlog**
   - Append a one-line link to the new spec under `## Up Next` in `tasks/backlog.md`, e.g.:
     ```markdown
     - [NNN-feature-name](specs/NNN-feature-name.md) — Short one-line summary
     ```

## Guardrails
- **Do not write or modify any application code.** Your sole deliverable is the spec file and the backlog entry.
