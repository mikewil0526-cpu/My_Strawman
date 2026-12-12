# Project memory

## Product intent & audience

- "Orbit AI Command Center" — AI-powered personal "operating system" (vite-react), explicitly not a generic ChatGPT clone.
- Modules: Command Center dashboard, Assistant (persistent chat), Memory (user-controlled context items), Automation Center (visual trigger+action builder), Research Center (sources, credibility ratings, notes, report export), Creative Studio, Business Hub, Settings & Privacy.
- Audience: power users / knowledge workers wanting a centralized AI workspace.

## Brand personality & voice

- Polished, futuristic, dark-first; honest and transparent in copy (no fake success states or invented claims).
- Plainly labeled limitations in UI (e.g., offline AI generation marked non-operational rather than simulated).

## Visual design & UX direction

- Dark futuristic UI: near-black backgrounds with cyan/violet accents; responsive, mobile-first attention; PWA-ready target.
- Truth Protocol badges in UI (e.g., "REASONED ANSWER", "UNVERIFIED", "CONFLICTING EVIDENCE") shown only when reflected in the answer text.
- Page-based routing per module; dashboard aggregates conversations, tasks, automations, memory, activity.
- Assistant shows online/offline status strip and labels which model responded; Settings shows live configured/needs-key provider badges.

## Decisions, constraints & rationale

- Truth Protocol as core product principle: AI answers distinguish facts, reasoning, hypotheses, unverified info, conflicts, unknowns; never fabricate citations or claim actions that didn't happen.
- Dual-mode architecture (newly added):
  - Online / Offline / Automatic mode selector in Settings; Automatic falls back on browser connectivity.
  - Online mode: AI via Supabase Edge Function with provider adapters — OpenAI gpt-4o-mini (working), Anthropic Claude 3.5 Sonnet and Google Gemini 1.5 Flash (adapters ready, need keys). API keys stay server-side as secrets; none stored in memory.
  - A status endpoint reports which providers have credentials.
  - Offline mode: conversations stored in browser localStorage (marked with offline icon), preserved across mode switches; no local model runtime yet, so offline generation is not operational and UI says so.
- Supabase Postgres tables: conversations, messages, memory_items, automations, automation_runs, research_topics/sources/notes, creative_projects, business_items, saved_messages; RLS enabled; single-tenant (no accounts).
- Memory: only enabled items sent to AI as context; items editable/disablable/deletable with source shown.
- Automations stored as drafts; execution not connected — manual runs honestly recorded as "skipped".
- Stack per `.bolt/prompt` (Tailwind, lucide-react, `@/` alias); no extra UI packages.
- Migrations applied; edge function deployed with Truth Protocol prompt; all modules built and routed.
- User has explored "syncing with ChatGPT" — clarified the app already uses OpenAI via its own backend; no direct ChatGPT sync exists. Briefs of project state may be requested for external AI tools.
- Not yet published — publish flow (`*.bolt.host`) is the intended path to a public link.

## Open questions & assumptions

- No provider API key set in Bolt Secrets yet (`OPENAI_API_KEY` or Anthropic/Google equivalent) — online chat errors until added.
- Remaining build items: local model runtime for real offline AI, PWA manifest, README.
- Phase 2+ roadmap: real automation execution, web-connected research, more AI providers, user accounts.
- Custom domain and publishing preferences not yet discussed.