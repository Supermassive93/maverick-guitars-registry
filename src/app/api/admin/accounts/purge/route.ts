import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { usernameHash } from '@/lib/username-hash'
import { IS_LOCAL_DEV } from '@/lib/config'

const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'
const REASONS = ['user_requested_gdpr', 'enforced_after_ban', 'enforced_rules_violation', 'illegal_content', 'other']
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// IMMEDIATE purge: no notice, no grace period. Needs a fresh authenticator code every single time; the database
// function independently refuses unless the session passed a TOTP check in the last two minutes.
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) return fail('Forbidden', 403)

  const supabase = await createSupabaseServerClient()
  const db = supabase as unknown as SupabaseClient
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Please sign in first.', 401)

  const body = await request.json().catch(() => null)
  const target = typeof body?.target === 'string' ? body.target : ''
  const reason = typeof body?.reason === 'string' ? body.reason : ''
  const note = typeof body?.note === 'string' ? body.note.trim() : ''
  const code = typeof body?.code === 'string' ? body.code.replace(/\s/g, '') : ''
  if (!/^[0-9a-f-]{36}$/.test(target) || !REASONS.includes(reason) || !note) return fail('A reason and a note are required.', 400)
  if (!/^\d{6}$/.test(code)) return fail('Enter a fresh 6-digit authenticator code.', 400)

  const { data: factors } = await supabase.auth.mfa.listFactors()
  const totp = factors?.totp?.find(f => f.status === 'verified')
  if (!totp) return fail('No authenticator is set up on this account.', 400)
  const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totp.id })
  if (chErr || !ch) return fail('Could not check your code. Please try again.', 400)
  const { error: vErr } = await supabase.auth.mfa.verify({ factorId: totp.id, challengeId: ch.id, code })
  if (vErr) return fail('That code was not accepted.', 400)

  const { data: tp } = await db.from('profiles').select('username').eq('id', target).maybeSingle()
  let hash: string
  try { hash = usernameHash((tp as { username: string | null } | null)?.username, target) }
  catch { return fail('Deletion is not available right now (hash key missing).', 503) }

  const { error } = await db.rpc('admin_purge_now', { p_target: target, p_username_hash: hash, p_reason: reason, p_note: note })
  if (error) return fail(error.message, 400)
  return NextResponse.json({ ok: true })
}
