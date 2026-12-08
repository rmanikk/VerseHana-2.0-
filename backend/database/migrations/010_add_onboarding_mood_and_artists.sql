-- =====================================================
-- VERSEHANA 2.0 — ONBOARDING MOOD AND FAVOURITE ARTISTS
-- =====================================================

ALTER TABLE user_onboarding_preferences
    ADD COLUMN IF NOT EXISTS selected_mood VARCHAR(100);

ALTER TABLE user_onboarding_preferences
    ADD COLUMN IF NOT EXISTS favorite_artist_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'valid_favorite_artist_ids'
    ) THEN
        ALTER TABLE user_onboarding_preferences
            ADD CONSTRAINT valid_favorite_artist_ids
            CHECK (jsonb_typeof(favorite_artist_ids) = 'array');
    END IF;
END;
$$;
