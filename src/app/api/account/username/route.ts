import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import { claimUsername, USERNAME_REGEX } from '@/lib/username-rules'
import { IS_LOCAL_DEV } from '@/lib/config'

const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// Members change their username here (never directly in the browser), so format, uniqueness and the
// reserved list are always checked. The user id comes from the verified session, not the request body.
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) return fail('Forbidden', 403)
  if (!rateLimit(`uname-set:${clientIp(request)}`, 10, 60 * 60_000)) return fail('Too many changes. Please try again later.', 429)

  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Please sign in first.', 401)

  const body = await request.json().catch(() => null)
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : ''
  if (!USERNAME_REGEX.test(username)) return fail('Usernames are 3–20 characters: letters, numbers, _ or -.', 400)

  try {
    if (!(await claimUsername(user.id, username))) return fail('That username is not available.', 409)
  } catch {
    return fail('Could not change your username right now.', 503)
  }
  return NextResponse.json({ ok: true, username })
}
