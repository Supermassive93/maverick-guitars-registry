// Sends a contact-form message to the project mailbox through Resend. Server-only.
// The mailbox address lives only in the CONTACT_INBOX environment variable, never in code or pages.
export async function sendContactMail(opts: {
  topicLabel: string
  message: string
  replyTo?: string
  signedInAs?: string
  aboutUsername?: { label: string; value: string }
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  const inbox = process.env.CONTACT_INBOX
  if (!apiKey || !inbox) return false

  const clean = (s: string) => s.replace(/[\r\n]+/g, ' ').trim()
  const preview = clean(opts.message).slice(0, 60)
  const text = [
    `Topic: ${opts.topicLabel}`,
    `Reply to: ${opts.replyTo ?? '(none given — cannot reply)'}`,
    `Signed in as: ${opts.signedInAs ?? '(not signed in)'}`,
    ...(opts.aboutUsername ? [`${opts.aboutUsername.label}: ${opts.aboutUsername.value}`] : []),
    '',
    opts.message,
  ].join('\n')

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Maverick Guitars Registry <no-reply@maverickguitars.org>',
        to: [inbox],
        subject: `[Contact: ${opts.topicLabel}] ${preview}`,
        text,
        ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    })
    return res.ok
  } catch {
    return false
  }
}
