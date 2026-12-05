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
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 })

  return NextResponse.json({ ok: true })
}
