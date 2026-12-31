/*
# Tighten server-only tables (workers, job_events)

1. Purpose
Workers and the append-only job event log must be writable ONLY by server-side
code (the Training Bridge edge function, which uses the service role). The browser
needs read access only.

2. Changes
- Drop the permissive write policies on `workers` and `job_events` for anon/authenticated.
- Add SELECT-only policies so the dashboard can still display them.
- Grants updated to match (SELECT only for anon/authenticated).
3. Security
- Reduces the "RLS policy always true" findings for these two tables from write-level
  to read-level; writes are now service-role exclusive.

4. Notes
- No data changes; policy-only migration, idempotent (drop-if-exists then create).
*/

DROP POLICY IF EXISTS "workers_all" ON workers;
DROP POLICY IF EXISTS "job_events_insert" ON workers;

DROP POLICY IF EXISTS "workers_select" ON workers;
CREATE POLICY "workers_select" ON workers FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "job_events_select" ON job_events;
CREATE POLICY "job_events_select" ON job_events FOR SELECT TO anon, authenticated USING (true);

GRANT SELECT ON workers TO anon, authenticated;
GRANT SELECT ON job_events TO anon, authenticated;
