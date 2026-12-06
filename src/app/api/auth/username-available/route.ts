import { NextResponse } from 'next/server'
import { usernameIsFree } from '@/lib/username-rules'
import { rateLimit, clientIp } from '@/lib/rate-limit'

const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,20}$/

export async function POST(request: Request) {
  if (!rateLimit(`uname:${clientIp(request)}`, 20, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 })
  }

  const body = await request.json().catch(() => null)
  const username = typeof body?.username === 'string' ? body.username.trim() : ''
  if (!USERNAME_REGEX.test(username)) {
    return NextResponse.json({ error: 'Invalid username' }, { status: 400 })
  }

  try {
    // Deliberately returns ONLY a boolean (taken and reserved look identical) — never an email, id or profile data.
    return NextResponse.json({ available: await usernameIsFree(username.toLowerCase()) })
  } catch {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  }
}
