---
trigger: always_on
---

# SplitPitch Project Rules

## Core Tech Stack
- **Framework**: Next.js (App Router) with React
- **Language**: TypeScript (strict typing)
- **Styling**: Tailwind CSS
- **Data Visualization**: Recharts
- **Backend / Database**: Supabase

## Engineering Conventions
- Keep changes modular, strictly typed, and aligned with existing project patterns (`app/`, `components/`, `lib/`, `services/`, `types/`, `constants/`).
- Avoid introducing unnecessary dependencies or duplicating existing utilities, types, or UI primitives.
- Follow existing naming, formatting, and component structure conventions across the repository.

## Safety & Guardrails
- **Never** modify database schemas (SQL migrations, Supabase table definitions) or production configuration files (`.env*`, `next.config.js`, deployment configs) without explicit user confirmation.
