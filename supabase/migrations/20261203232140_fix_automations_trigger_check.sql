/*
# Fix automations trigger_type constraint

1. Modified tables
- `automations`: the CHECK constraint on `trigger_type` was created with a typo
  ('real' instead of 'event'). This migration replaces it so valid values are
  'schedule', 'manual', or 'event'.

2. Security
- No security changes; RLS and grants unchanged.
*/

ALTER TABLE automations DROP CONSTRAINT IF EXISTS automations_trigger_type_check;

ALTER TABLE automations ADD CONSTRAINT automations_trigger_type_check
CHECK (trigger_type IN ('schedule','manual','event'));
