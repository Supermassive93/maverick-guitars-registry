import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import { verifyTurnstile } from '@/lib/turnstile'
import { sendContactMail } from '@/lib/contact-mail'
import { IS_LOCAL_DEV } from '@/lib/config'

const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TOPICS: Record<string, string> = {
  general: 'General question',
  copyright: 'Copyright or take-down request',
  privacy: 'Privacy or data request',
  problem: 'Problem with the site',
  other: 'Something else',
  report_user: 'Report a member / request a ban',
  account_request: 'Account deletion request or appeal',
}
// Topics that are about a specific account. The username is required so we can find it.
const ACCOUNT_TOPICS: Record<string, string> = { report_user: 'Member being reported', account_request: 'Account username' }
const USERNAME_GIVEN = /^[A-Za-z0-9_-]{3,30}$/

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(request: Request) {
  // Only our own pages may call this from a browser
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) {
    return fail('Forbidden', 403)
  }

  const ip = clientIp(request)
  if (!rateLimit(`contact:${ip}`, 3, 60 * 60_000)) {
    return fail('You have sent several messages recently. Please try again later.', 429)
  }

  const body = await request.json().catch(() => null)
  if (!body) return fail('Invalid request.', 400)

  // Honeypot: real people never see or fill this field. Pretend success so bots learn nothing.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return NextResponse.json({ ok: true })
  }

  const supabase = await createSupabaseServerClient()

  // The switch is enforced here, not just on the page. Fails closed if it can't be read.
  const { data: settings } = await supabase.from('site_settings').select('contact_open').maybeSingle()
  if ((settings as { contact_open?: boolean } | null)?.contact_open !== true) {
    return fail('The contact form is currently closed.', 403)
  }

  const topicLabel = TOPICS[typeof body.topic === 'string' ? body.topic : '']
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  let replyTo = typeof body.replyEmail === 'string' ? body.replyEmail.trim().toLowerCase() : ''

  if (!topicLabel) return fail('Please choose a topic.', 400)
  const topicKey = typeof body.topic === 'string' ? body.topic : ''
  const aboutRaw = typeof body.aboutUsername === 'string' ? body.aboutUsername.trim().replace(/^@/, '') : ''
  const aboutLabel = ACCOUNT_TOPICS[topicKey]
  if (aboutLabel && !USERNAME_GIVEN.test(aboutRaw)) return fail('Please enter the username (3–30 letters, numbers, _ or -).', 400)
  if (message.length < 10) return fail('Please write a little more (at least 10 characters).', 400)
  if (message.length > 4000) return fail('Your message is too long (4,000 characters maximum).', 400)
  if ((message.match(/https?:\/\//gi) ?? []).length > 2) return fail('Please include no more than two links.', 400)
  if (replyTo && (replyTo.length > 254 || !EMAIL_REGEX.test(replyTo))) return fail('That email address does not look right.', 400)

  if (!(await verifyTurnstile(typeof body.captchaToken === 'string' ? body.captchaToken : null, ip))) {
    return fail('The bot check did not complete. Please refresh the page and try again.', 400)
  }

  // Signed-in members: reply to their account email (read from the login system, not stored by us)
  let signedInAs: string | undefined
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('username').eq('id', user.id).single()
    signedInAs = profile?.username ?? undefined
    if (!replyTo && user.email) replyTo = user.email
  }

  // Appeals and deletion requests need a way to reply (banned members cannot sign in)
  if (topicKey === 'account_request' && !replyTo) return fail('Please give the email address on the account so we can reply.', 400)

  const sent = await sendContactMail({
    topicLabel, message, replyTo: replyTo || undefined, signedInAs,
    ...(aboutLabel ? { aboutUsername: { label: aboutLabel, value: aboutRaw } } : {}),
  })
  if (!sent) return fail('Sorry, we could not send your message right now. Please try again later.', 502)

  return NextResponse.json({ ok: true })
}
