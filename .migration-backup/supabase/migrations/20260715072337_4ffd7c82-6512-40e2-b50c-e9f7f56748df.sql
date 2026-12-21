
-- 1. Update handle_new_user to auto-admin the three emails (plus the existing owner)
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  lower_email text := lower(NEW.email);
  is_admin_email boolean := lower_email IN (
    'richforeverglobal@gmail.com',
    '90371maledu@gmail.com',
    'karabojosephmaledu@gmail.com',
    'k4yddu@gmail.com'
  );
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    'approved'::public.approval_status
  ) ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        status = 'approved'::public.approval_status,
        updated_at = now();

  IF is_admin_email THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$;

-- 2. Backfill: grant admin + super_admin to any existing profile matching the three emails
INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'super_admin'::public.app_role
FROM public.profiles p
WHERE lower(p.email) IN ('90371maledu@gmail.com', 'karabojosephmaledu@gmail.com', 'k4yddu@gmail.com')
ON CONFLICT DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'admin'::public.app_role
FROM public.profiles p
WHERE lower(p.email) IN ('90371maledu@gmail.com', 'karabojosephmaledu@gmail.com', 'k4yddu@gmail.com')
ON CONFLICT DO NOTHING;

-- 3. Seed the Pulse Entry Strategy (only if not already present)
INSERT INTO public.strategies (name, category, description, short_code, weight, enabled)
SELECT
  'Pulse Entry Strategy',
  'Confluence',
  'Disciplined return-to-zone entry framework. Waits for a confirmed push away from a Pulse Zone, a pullback back into it, and confirmation before triggering. Works as an additional confluence layer alongside all other enabled strategies.',
  'PULSE',
  1,
  true
WHERE NOT EXISTS (SELECT 1 FROM public.strategies WHERE lower(name) = 'pulse entry strategy');

-- 4. Seed the Pulse Entry knowledge document (idempotent by title)
INSERT INTO public.strategy_documents (strategy_id, kind, title, mime, extracted_text)
SELECT
  s.id,
  'note',
  'Pulse Entry Strategy — Full Ruleset',
  'text/plain',
$doc$PULSE ENTRY STRATEGY — FULL RULESET

Purpose
This is an ADDITIONAL confluence strategy. It never replaces any other uploaded strategy. It must work TOGETHER with every other enabled strategy to strengthen or invalidate a trade decision.

Core Principle
Markets do not move in straight lines. They move in cycles: push, pullback, push, pullback. The AI must NEVER chase the push. Instead, it must wait for the pullback back into a well-defined zone before considering entry.

Pulse Zone Detection
A Pulse Zone is a price area that has produced repeated market reaction. Identify one when any of the following are present:
- Multiple reactions off the same horizontal area
- Repeated rejection candles
- Clear buying or selling interest (visible absorption / wicks / long-body reactions)
- Prior swing highs / swing lows
- Administrator-drawn horizontal levels on the chart (these have the HIGHEST priority)
- Higher-timeframe reaction areas
- Zones defined by other uploaded strategies (supply/demand, order block, FVG, liquidity, etc.)

Combine confirmations rather than relying on any single one. Never mistake an MT5 Bid / Ask price line for a manually drawn horizontal level.

Wait for the Push
The AI must first confirm price has made a CLEAR push away from the Pulse Zone with visible momentum. Never recommend an entry just because price is pushing strongly.

Wait for the Return
After a confirmed push, wait for price to return toward the Pulse Zone. The return is the opportunity. The strategy trades the RETURN, not the breakout.

Fake Pulse Detection
A Fake Pulse is a shallow break beyond the zone that entices premature entries and traps momentum traders. If price has not returned to the Pulse Zone yet, classify the setup as a Fake Pulse and DO NOT generate an entry. Advise the user to wait for the proper return.

True Pulse Entry — All Conditions Required
A True Pulse Entry is only valid when ALL of the following are true:
1. A valid Pulse Zone exists.
2. Price makes a clear push away from the zone.
3. Price returns to the Pulse Zone.
4. Price shows confirmation INSIDE the Pulse Zone. Acceptable confirmations (any that appear in the uploaded strategy documents):
   - Rejection candles (pin bars, engulfing, hammer, shooting star)
   - Market structure confirmation
   - Break and Retest
   - Liquidity reaction (sweep and reclaim)
   - Break of Structure (BOS)
   - Change of Character (CHoCH)
   - Trend confirmation
   - Volume confirmation when visible
   - Any additional confirmation defined by other uploaded strategies

Only after these confirmations align may the AI generate a trade entry.

Buying Example
- Identify an important Pulse Zone below current price.
- Wait for price to push upward, away from the zone.
- Wait for price to retrace back INTO the Pulse Zone.
- Look for confirmation inside the zone.
- Generate the BUY entry with defined SL below the zone and TP into the next liquidity area.

Selling Example
- Identify an important Pulse Zone above current price.
- Wait for price to push downward, away from the zone.
- Wait for price to retrace back INTO the Pulse Zone.
- Look for confirmation inside the zone.
- Generate the SELL entry with defined SL above the zone and TP into the next liquidity area.

Confluence Integration
Pulse Entry NEVER works alone. It increases confidence only when combined with confirmations from other uploaded strategies. The more strategies that align, the higher the confidence score.

Analysis Output
When Pulse Entry contributes to the final decision, add these items to the confluence list (only the ones actually present):
- Pulse Zone Identified
- Valid Push Detected
- Pullback Into Pulse Zone
- True Pulse Entry Confirmed
- Break and Retest
- Higher Timeframe Zone Alignment
- BOS Confirmed
- Trend Alignment
- Rejection Candle in Zone
- Liquidity Sweep Reclaimed

Trading Philosophy
Do not chase the move. Wait for the return. The highest-probability entries occur after price returns to an important area and confirms continuation.$doc$
FROM public.strategies s
WHERE lower(s.name) = 'pulse entry strategy'
  AND NOT EXISTS (
    SELECT 1 FROM public.strategy_documents d
    WHERE d.strategy_id = s.id AND d.title = 'Pulse Entry Strategy — Full Ruleset'
  );
