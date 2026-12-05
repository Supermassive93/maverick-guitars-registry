// Server-side verification of a Cloudflare Turnstile token (the app's own check, separate from Supabase's).
// Fails closed in production if the secret is missing. In local dev with no secret configured it is skipped.
export async function verifyTurnstile(token: string | undefined | null, ip?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return process.env.NODE_ENV !== 'production'
  if (!token) return false
  try {
    const body = new URLSearchParams({ secret, response: token })
    if (ip && ip !== 'unknown') body.set('remoteip', ip)
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8_000),
    })
    const data = await res.json()
    return data?.success === true
  } catch {
    return false
  }
}
