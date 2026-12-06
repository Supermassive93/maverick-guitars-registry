import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import { IS_LOCAL_DEV } from '@/lib/config'

const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// Step 2: the signed-in member presents the emailed token. This starts the 7-day grace period.
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) return fail('Forbidden', 403)
  if (!rateLimit(`delconf:${clientIp(request)}`, 10, 60 * 60_000)) return fail('Too many attempts. Please try again later.', 429)

  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Please sign in first.', 401)

  const body = await request.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  if (!/^[0-9a-f]{64}$/.test(token)) return fail('This confirmation link is invalid or has expired.', 400)

  const { data: due, error } = await (supabase as unknown as SupabaseClient).rpc('confirm_account_deletion', { p_token: token })
  if (error) return fail(error.message, 400)
  return NextResponse.json({ ok: true, due })
}
