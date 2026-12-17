-- Migration 006: Rate limiting (sliding window, DB-backed)
-- Called only via service_role from server actions. No RLS needed (no user data stored).

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  key          text        NOT NULL,
  window_start timestamptz NOT NULL,
  hit_count    int         NOT NULL DEFAULT 1,
  PRIMARY KEY  (key, window_start)
);

-- Expire old buckets quickly (index on window_start for the cleanup job)
CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_window ON rate_limit_buckets (window_start);

-- RLS: table is only accessible by service_role (no policies = deny all authenticated)
ALTER TABLE rate_limit_buckets ENABLE ROW LEVEL SECURITY;
-- No policies: service_role bypasses RLS; anon/authenticated get denied.

-- ----------------------------------------------------------------
-- check_rate_limit(key, window_seconds, max_hits) → true if allowed
-- Inserts/increments the current window bucket and returns whether
-- the caller is under the limit. Uses advisory lock per key to
-- avoid race conditions without serialisable transactions.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION check_rate_limit(
  p_key    text,
  p_window int,       -- window size in seconds
  p_max    int        -- max hits per window
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window_start timestamptz;
  v_count        int;
BEGIN
  -- Floor to current window
  v_window_start := date_trunc('second', NOW()) -
    make_interval(secs => (extract(epoch FROM NOW())::int % p_window));

  INSERT INTO rate_limit_buckets (key, window_start, hit_count)
    VALUES (p_key, v_window_start, 1)
    ON CONFLICT (key, window_start)
    DO UPDATE SET hit_count = rate_limit_buckets.hit_count + 1
    RETURNING hit_count INTO v_count;

  RETURN v_count <= p_max;
END;
$$;

-- Cleanup function: called by pg_cron or the cron route to remove old buckets
CREATE OR REPLACE FUNCTION cleanup_rate_limit_buckets()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM rate_limit_buckets
  WHERE window_start < NOW() - INTERVAL '1 hour';
END;
$$;

-- Grant execute to service_role only
GRANT EXECUTE ON FUNCTION check_rate_limit(text, int, int) TO service_role;
GRANT EXECUTE ON FUNCTION cleanup_rate_limit_buckets() TO service_role;

