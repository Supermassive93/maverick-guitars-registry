import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { rateLimit, clientIp } from '@/lib/rate-limit'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Always answers the same way, whether or not the address has an account (no account enumeration).
export async function POST(request: Request) {
  if (!rateLimit(`forgot-ip:${clientIp(request)}`, 5, 10 * 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please wait a few minutes and try again.' }, { status: 429 })
  }

  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const captchaToken = typeof body?.captchaToken === 'string' ? body.captchaToken : undefined
  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
  }

  // Also cap per address, so nobody can use this to flood one person's inbox
  if (rateLimit(`forgot-email:${email}`, 3, 60 * 60_000)) {
    const supabase = await createSupabaseServerClient()
    await supabase.auth.resetPasswordForEmail(email, { captchaToken }).catch(() => null)
  }

  return NextResponse.json({ ok: true })
}
