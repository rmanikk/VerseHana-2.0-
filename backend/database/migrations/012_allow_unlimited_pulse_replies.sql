-- Allow Pulse replies to be nested without a fixed depth limit.
-- The composite foreign key still ensures the parent belongs to the same post.

DROP TRIGGER IF EXISTS trg_enforce_pulse_reply_depth ON pulse_replies;

DROP FUNCTION IF EXISTS enforce_pulse_reply_depth();
