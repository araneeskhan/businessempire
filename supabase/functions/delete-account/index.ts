// Supabase Edge Function: delete-account
//
// Called by the mobile client when a signed-in user requests account deletion.
// The client SDK cannot delete an auth user (service-role only), so this Edge
// Function acts as the trusted intermediary.
//
// Flow:
//   1. Verify the caller's JWT → get their user_id
//   2. Delete game_saves row    (explicit; FK cascade from auth.users would do it too)
//   3. Delete profiles row      (explicit; FK cascade from auth.users would do it too)
//   4. Delete the auth user via admin API
//
// Idempotent: "User not found" on step 4 is treated as success so retries are safe.
//
// Required env vars (set in Supabase dashboard → Project Settings → Edge Functions):
//   SUPABASE_URL               (auto-injected by the runtime)
//   SUPABASE_SERVICE_ROLE_KEY  (set manually — NEVER expose to clients)
//   SUPABASE_ANON_KEY          (auto-injected by the runtime)

import { serve }        from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL       = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY   = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY           = Deno.env.get('SUPABASE_ANON_KEY')!;

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

serve(async (req) => {
  // CORS preflight
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST')   return json({ error: 'Method not allowed' }, 405);

  try {
    // ── 1. Authenticate the caller ────────────────────────────────────────────
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'Missing or malformed Authorization header' }, 401);
    }
    const jwt = authHeader.slice(7);

    // Use the anon client with the caller's JWT to verify it server-side.
    const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth:   { autoRefreshToken: false, persistSession: false },
    });
    const { data: { user }, error: authErr } = await callerClient.auth.getUser();
    if (authErr || !user) {
      console.error('[delete-account] JWT verification failed:', authErr?.message);
      return json({ error: 'Invalid or expired token' }, 401);
    }

    const userId = user.id;
    console.log('[delete-account] Deleting account for user:', userId);

    // ── 2. Admin client (service-role) — never touches the client ────────────
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ── 3. Delete data rows (FK ON DELETE CASCADE would handle it, but be explicit) ──
    const { error: saveErr } = await admin
      .from('game_saves')
      .delete()
      .eq('user_id', userId);
    if (saveErr) console.warn('[delete-account] game_saves delete error (non-fatal):', saveErr.message);

    const { error: profileErr } = await admin
      .from('profiles')
      .delete()
      .eq('id', userId);
    if (profileErr) console.warn('[delete-account] profiles delete error (non-fatal):', profileErr.message);

    // ── 4. Delete the auth user ───────────────────────────────────────────────
    const { error: deleteErr } = await admin.auth.admin.deleteUser(userId);

    if (deleteErr) {
      // "User not found" means a previous attempt already succeeded — treat as success.
      const alreadyGone = deleteErr.message.toLowerCase().includes('user not found')
                       || deleteErr.message.toLowerCase().includes('not found');
      if (!alreadyGone) {
        console.error('[delete-account] Admin deleteUser failed:', deleteErr.message);
        return json({ error: 'Failed to delete auth user' }, 500);
      }
      console.log('[delete-account] User already deleted — treating as success');
    }

    console.log('[delete-account] Success for user:', userId);
    return json({ success: true });

  } catch (err) {
    console.error('[delete-account] Unexpected error:', err);
    return json({ error: 'Internal server error' }, 500);
  }
});
