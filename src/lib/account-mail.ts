// Server-only. Account emails (deletion confirmation / notice) sent through Resend.
// Members are told to use the contact form to reach us; no support address is printed here.
import { IS_LOCAL_DEV } from '@/lib/config'

export const SITE_URL = IS_LOCAL_DEV ? 'http://localhost:3000' : 'https://www.maverickguitars.org'

async function send(to: string, subject: string, text: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return false
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Maverick Guitars Registry <no-reply@maverickguitars.org>', to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    })
    return res.ok
  } catch {
    return false
  }
}

const SIGN_OFF = '\nMaverick Guitars Registry - an independent, community-supported project\nwww.maverickguitars.org'

export function sendDeletionConfirmation(to: string, token: string) {
  const link = `${SITE_URL}/account/confirm-deletion?token=${encodeURIComponent(token)}`
  return send(to, 'Confirm deleting your Maverick Guitars Registry account', [
    'We received a request to delete your Maverick Guitars Registry account.',
    '',
    'To go ahead, open this link while signed in (it expires in 24 hours):',
    link,
    '',
    'Nothing is deleted yet. After you confirm, there is a 7-day grace period. You can cancel at any time during it by signing in and pressing "Cancel deletion" on your profile. After 7 days your account and sign-in details are permanently erased. Guitars you registered stay in the registry, but are no longer linked to you.',
    '',
    'If you did not ask for this, ignore this email and consider changing your password.',
    SIGN_OFF,
  ].join('\n'))
}

export function sendAdminDeletionNotice(to: string, dueIso: string) {
  const due = new Date(dueIso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return send(to, 'Notice: your Maverick Guitars Registry account is scheduled for deletion', [
    `An administrator has scheduled your Maverick Guitars Registry account for deletion on ${due}.`,
    '',
    `If you believe this is a mistake, you can appeal before that date using the contact form at ${SITE_URL}/contact (please include your username).`,
    '',
    'When the account is deleted, your account and sign-in details are permanently erased. Guitars you registered stay in the registry, but are no longer linked to you.',
    SIGN_OFF,
  ].join('\n'))
}
