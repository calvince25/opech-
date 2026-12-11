-- Mells Fashion admin workspace and blog draft autosave support.
-- Apply once in the existing production Supabase project.
-- This migration is additive: it does not delete, rewrite or reseed blog records.

ALTER TABLE public.blog_posts
  ADD COLUMN IF NOT EXISTS draft_data JSONB,
  ADD COLUMN IF NOT EXISTS draft_updated_at TIMESTAMPTZ;

COMMENT ON COLUMN public.blog_posts.draft_data IS
  'Private admin autosave payload. Public pages continue reading the published columns.';
COMMENT ON COLUMN public.blog_posts.draft_updated_at IS
  'Last timestamp at which the private admin draft payload was autosaved.';
