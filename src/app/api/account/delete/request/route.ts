import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import { usernameHash } from '@/lib/username-hash'
import { sendDeletionConfirmation } from '@/lib/account-mail'
import { IS_LOCAL_DEV } from '@/lib/config'

const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'
const REASONS = ['sold_guitar', 'privacy_request', 'not_using', 'other', 'no_answer']
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// Step 1 of self-service deletion: signed-in member (plus a 2FA code if they use 2FA) asks for a confirmation
// email. Nothing is scheduled until they open the emailed link and confirm.
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) return fail('Forbidden', 403)
  if (!rateLimit(`delreq:${clientIp(request)}`, 5, 60 * 60_000)) return fail('Too many requests. Please try again later.', 429)

  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !user.email) return fail('Please sign in first.', 401)

  const body = await request.json().catch(() => null)
  const reason = typeof body?.reason === 'string' && REASONS.includes(body.reason) ? body.reason : null

  // 2FA members must enter a current code
  const { data: factors } = await supabase.auth.mfa.listFactors()
  const totp = factors?.totp?.find(f => f.status === 'verified')
  if (totp) {
    const code = typeof body?.code === 'string' ? body.code.replace(/\s/g, '') : ''
    if (!/^\d{6}$/.test(code)) return fail('Enter the 6-digit code from your authenticator app.', 400)
    const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totp.id })
    if (chErr || !ch) return fail('Could not check your code. Please try again.', 400)
    const { error: vErr } = await supabase.auth.mfa.verify({ factorId: totp.id, challengeId: ch.id, code })
    if (vErr) return fail('That code was not accepted.', 400)
  }

  const db = supabase as unknown as SupabaseClient
  const { data: profile } = await db.from('profiles').select('username').eq('id', user.id).single()

  let hash: string
  try { hash = usernameHash((profile as { username: string | null } | null)?.username, user.id) }
  catch { return fail('Account deletion is not available right now.', 503) }

  const { data: token, error } = await db.rpc('request_account_deletion', { p_username_hash: hash, p_reason: reason })
  if (error || typeof token !== 'string') return fail(error?.message ?? 'Could not start deletion.', 400)

  if (!(await sendDeletionConfirmation(user.email, token))) return fail('We could not send the confirmation email. Please try again.', 502)
  return NextResponse.json({ ok: true })
}
