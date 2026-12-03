/*
# Create Orbit AI module tables

1. New Tables
- `memory_items`: user-controlled memory for the assistant.
  - `id`, `kind` (preference|goal|fact|project|instruction), `title`, `content`,
    `enabled` (boolean), `source` (text describing origin), `created_at`, `updated_at`
- `automations`: saved automation definitions.
  - `id`, `name`, `trigger_type` (schedule|manual|event), `trigger_config` (jsonb),
    `actions` (jsonb array of action steps), `enabled`, `status` (draft|ready|demo),
    `last_run_at`, `created_at`, `updated_at`
- `automation_runs`: history of automation executions.
  - `id`, `automation_id` (FK cascade), `status` (success|failed|skipped), `detail`, `created_at`
- `research_topics`: research workspaces.
  - `id`, `title`, `question`, `summary`, `created_at`, `updated_at`
- `research_sources`: collected sources for a topic.
  - `id`, `topic_id` (FK cascade), `title`, `url`, `credibility` (high|medium|low|unrated),
    `notes`, `created_at`
- `research_notes`: notes/evidence for a topic.
  - `id`, `topic_id` (FK cascade), `content`, `kind` (finding|reasoning|question|conflict), `created_at`
- `creative_projects`: creative studio projects.
  - `id`, `kind` (writing|story|characters|music|video|script|social|branding|image|other),
    `title`, `body`, `created_at`, `updated_at`
- `business_items`: business hub entries.
  - `id`, `kind` (idea|project|task|doc|strategy|marketing|finance),
    `title`, `body`, `status` (open|in_progress|done), `due_date` (date, nullable),
    `created_at`, `updated_at`
- `saved_messages`: saved assistant responses.
  - `id`, `conversation_id` (uuid, no FK — conversations may be deleted), `content`, `created_at`

2. Security
- RLS enabled on every table.
- Single-tenant app (no sign-in): policies and grants target `anon, authenticated`
  with USING/WITH CHECK (true) — data is intentionally shared for this app.
- Grants limited to the verbs each module actually uses.
*/

CREATE TABLE IF NOT EXISTS memory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'fact' CHECK (kind IN ('preference','goal','fact','project','instruction')),
  title text NOT NULL,
  content text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'Added manually',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  trigger_type text NOT NULL DEFAULT 'manual' CHECK (trigger_type IN ('schedule','real'))
,  trigger_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  enabled boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','demo')),
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  automation_id uuid NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('success','failed','skipped')),
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS research_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  question text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS research_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES research_topics(id) ON DELETE CASCADE,
  title text NOT NULL,
  url text NOT NULL DEFAULT '',
  credibility text NOT NULL DEFAULT 'unrated' CHECK (credibility IN ('high','medium','low','unrated')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS research_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES research_topics(id) ON DELETE CASCADE,
  content text NOT NULL,
  kind text NOT NULL DEFAULT 'finding' CHECK (kind IN ('finding','reasoning','question','conflict')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS creative_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'writing' CHECK (kind IN ('writing','story','characters','music','video','script','social','branding','image','other')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS business_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'task' CHECK (kind IN ('idea','project','task','doc','strategy','marketing','finance')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done')),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS saved_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE memory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE creative_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON memory_items TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON automations TO anon, authenticated;
GRANT SELECT, INSERT ON automation_runs TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON research_topics TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON research_sources TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON research_notes TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON creative_projects TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON business_items TO anon, authenticated;
GRANT SELECT, INSERT ON saved_messages TO anon, authenticated;

DROP POLICY IF EXISTS "anon_crud_memory_items" ON memory_items;
CREATE POLICY "anon_crud_memory_items" ON memory_items FOR ALL
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_crud_automations" ON automations;
CREATE POLICY "anon_crud_automations" ON automations FOR ALL
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_insert_automation_runs" ON automation_runs;
CREATE POLICY "anon_insert_automation_runs" ON automation_runs FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_select_automation_runs" ON automation_runs;
CREATE POLICY "anon_select_automation_runs" ON automation_runs FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_crud_research_topics" ON research_topics;
CREATE POLICY "anon_crud_research_topics" ON research_topics FOR ALL
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_crud_research_sources" ON research_sources;
CREATE POLICY "anon_crud_research_sources" ON research_sources FOR ALL
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_crud_research_notes" ON research_notes;
CREATE POLICY "anon_crud_research_notes" ON research_notes FOR ALL
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_crud_creative_projects" ON creative_projects;
CREATE POLICY "anon_crud_creative_projects" ON creative_projects FOR ALL
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_crud_business_items" ON business_items;
CREATE POLICY "anon_crud_business_items" ON business_items FOR ALL
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_insert_saved_messages" ON saved_messages;
CREATE POLICY "anon_insert_saved_messages" ON saved_messages FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_select_saved_messages" ON saved_messages;
CREATE POLICY "anon_select_saved_messages" ON saved_messages FOR SELECT
TO anon, authenticated USING (true);
