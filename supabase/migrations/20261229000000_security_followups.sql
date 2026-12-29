-- Security follow-ups: public share RPC returns an explicit report-only shape.
--
-- Previously get_shared_simulation() returned SETOF public.simulations
-- (SELECT *), so anonymous callers received internal columns such as user_id,
-- share_token and group_id alongside the public report. Drop and recreate the
-- function with an explicit column list so the public contract is narrow and
-- stable.

DROP FUNCTION IF EXISTS public.get_shared_simulation(text);

CREATE FUNCTION public.get_shared_simulation(_token text)
RETURNS TABLE (
  id uuid,
  created_at timestamp with time zone,
  product_description text,
  crowd_size integer,
  overall_score integer,
  sentiment_breakdown jsonb,
  top_objections jsonb,
  top_strengths jsonb,
  sharpened_pitch text,
  key_quote text,
  key_quote_agent text,
  agent_posts jsonb,
  shared_at timestamp with time zone
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id,
    s.created_at,
    s.product_description,
    s.crowd_size,
    s.overall_score,
    s.sentiment_breakdown,
    s.top_objections,
    s.top_strengths,
    s.sharpened_pitch,
    s.key_quote,
    s.key_quote_agent,
    s.agent_posts,
    s.shared_at
  FROM public.simulations s
  WHERE s.share_token IS NOT NULL
    AND s.share_token = _token
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_shared_simulation(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_shared_simulation(text) TO anon, authenticated;
