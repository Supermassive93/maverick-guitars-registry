import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { resolveEmailFromUsername } from '@/lib/username-db'
import { rateLimit, clientIp } from '@/lib/rate-limit'

const GENERIC_ERROR = 'Invalid credentials. Check your username/email and password.'

export async function POST(request: Request) {
  const ip = clientIp(request)
  if (!rateLimit(`login:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: 'Too many attempts. Please wait a minute and try again.' }, { status: 429 })
  }

  const body = await request.json().catch(() => null)
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  const captchaToken = typeof body?.captchaToken === 'string' ? body.captchaToken : undefined
  if (!identifier || !password || identifier.length > 254 || password.length > 200) {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 })
  }

  let email = identifier
  if (!identifier.includes('@')) {
    try {
      // Resolved on the server only; the email is never sent back to the browser.
      const resolved = await resolveEmailFromUsername(identifier.toLowerCase())
      if (!resolved) return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 })
      email = resolved
    } catch {
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 })
    }
  }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
  if (error) {
    // A failed bot check is not a credentials problem: say so, so real users know to refresh
    if (error.code === 'captcha_failed') {
      return NextResponse.json({ error: 'The bot check did not complete. Please refresh the page and try again.' }, { status: 400 })
    }
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 })
  }

  // 2FA is required if the account already has it enrolled, and ALWAYS for super admins
  // (an admin with no factor yet is sent to the setup screen instead of straight in).
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  const needsCode = aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2'
  let isAdmin = false
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    isAdmin = profile?.role === 'super_admin'
  }
  const mfaRequired = (needsCode || isAdmin) && aal?.currentLevel !== 'aal2'

  return NextResponse.json({ ok: true, mfaRequired })
}
