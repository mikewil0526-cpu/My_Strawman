# Project memory

## Product intent & audience

- "Orbit AI Command Center" — AI-powered personal "operating system" (vite-react), explicitly not a generic ChatGPT clone.
- Modules: Command Center dashboard, Assistant (persistent chat), Memory (user-controlled context items), Automation Center (visual trigger+action builder), Research Center (sources, credibility ratings, notes, report export), Creative Studio, Business Hub, Settings & Privacy.
- Audience: power users / knowledge workers wanting a centralized AI workspace.

## Brand personality & voice

- Polished, futuristic, dark-first; honest and transparent in copy (no fake success states or invented claims).

## Visual design & UX direction

- Dark futuristic UI: near-black backgrounds with cyan/violet accents; responsive, mobile-first attention; PWA-ready target.
- Truth Protocol badges in UI (e.g., "REASONED ANSWER", "UNVERIFIED", "CONFLICTING EVIDENCE") shown only when reflected in the answer text.
- Page-based routing per module; dashboard aggregates conversations, tasks, automations, memory, activity.

## Decisions, constraints & rationale

- Truth Protocol as core product principle: AI answers distinguish facts, reasoning, hypotheses, unverified info, conflicts, unknowns; never fabricate citations or claim actions that didn't happen.
- Supabase Postgres tables: conversations, messages, memory_items, automations, automation_runs, research_topics/sources/notes, creative_projects, business_items, saved_messages; RLS enabled; single-tenant (no accounts).
- Memory: only enabled items sent to AI as context; items editable/disablable/deletable with source shown.
- Automations stored as drafts; execution not connected — manual runs honestly recorded as "skipped".
- AI via Supabase Edge Function, OpenAI gpt-4o-mini (fallback gpt-3.5-turbo); key server-side via `OPENAI_API_KEY` Bolt secret.
- Stack per `.bolt/prompt` (Tailwind, lucide-react, `@/` alias); no extra UI packages.
- Migrations applied; edge function deployed with Truth Protocol prompt.
- Not yet published — publish flow (`*.bolt.host`) is the intended path to a public link.

## Open questions & assumptions

- `OPENAI_API_KEY` secret not yet set — chat errors until added.
- Router not yet wired to display all module pages (main screen shows old chat placeholder).
- Remaining build items: PWA manifest, README.
- Phase 2+ roadmap: real automation execution, web-connected research, more AI providers (Anthropic/Google/open-weight marked "planned"), user accounts.
- Custom domain and publishing preferences not yet discussed.