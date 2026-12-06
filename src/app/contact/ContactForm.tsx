'use client'

import { useState } from 'react'
import Link from 'next/link'
import TurnstileWidget, { TURNSTILE_ENABLED } from '@/components/TurnstileWidget'

const inputStyle: React.CSSProperties = {
  width: '100%', background: '#1e1e1e', border: '1px solid rgba(255,255,255,0.12)',
  padding: '10px 12px', color: '#f0ede8', fontSize: '14px', fontFamily: 'var(--font-dm-sans)', outline: 'none',
}
const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: '12px', color: '#9e9b96', fontFamily: 'var(--font-dm-mono)', marginBottom: '6px', letterSpacing: '0.5px',
}
const TOPICS = [
  { value: 'general', label: 'General question' },
  { value: 'copyright', label: 'Copyright or take-down request' },
  { value: 'privacy', label: 'Privacy or data request' },
  { value: 'problem', label: 'Problem with the site' },
  { value: 'report_user', label: 'Report a member / request a ban' },
  { value: 'account_request', label: 'Account deletion request or appeal' },
  { value: 'other', label: 'Something else' },
  { value: 'register', label: "I'd like to register a guitar" },
  { value: 'contribute', label: "I'd like to contribute archive material" },
]

const linkStyle: React.CSSProperties = { color: '#c8a96e', textDecoration: 'underline', textUnderlineOffset: '3px' }
const buttonLink: React.CSSProperties = {
  display: 'inline-block', background: '#c8a96e', color: '#000', fontFamily: 'var(--font-dm-mono)', fontSize: '12px',
  fontWeight: 500, letterSpacing: '1px', padding: '10px 18px', textDecoration: 'none', textTransform: 'uppercase',
}
const ghostLink: React.CSSProperties = { ...buttonLink, background: 'transparent', color: '#c8a96e', border: '1px solid rgba(200,169,110,0.4)' }

export default function ContactForm({ signedIn, registrationOpen, submissionsOpen, contributionsOpen }: {
  signedIn: boolean; registrationOpen: boolean; submissionsOpen: boolean; contributionsOpen: boolean
}) {
  const [topic, setTopic] = useState('general')
  const [message, setMessage] = useState('')
  const [replyEmail, setReplyEmail] = useState('')
  const [aboutUsername, setAboutUsername] = useState('')
  const [website, setWebsite] = useState('') // honeypot: hidden from people, bots fill it in
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setState('sending')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, message, replyEmail, aboutUsername, website, captchaToken: captcha }),
      })
      if (res.ok) { setState('sent'); return }
      const data = await res.json().catch(() => null)
      setError(data?.error ?? 'Something went wrong. Please try again.')
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setState('idle')
    setCaptchaReset(n => n + 1)
  }

  const aboutAccount = topic === 'report_user' || topic === 'account_request'
  const emailRequired = topic === 'account_request' && !signedIn
  const guide = topic === 'register' || topic === 'contribute'
  const forGuitar = topic === 'register'
  const targetOpen = forGuitar ? submissionsOpen : contributionsOpen
  const targetPath = forGuitar ? '/submit' : '/contribute'
  const targetLabel = forGuitar ? 'Submit Your Guitar' : 'Contribute material'

  const header = (
    <div style={{ marginBottom: '32px', textAlign: 'center' }}>
      <Link href="/" style={{ textDecoration: 'none' }}>
        <span style={{ fontFamily: 'var(--font-bebas)', fontSize: '24px', letterSpacing: '3px', color: '#c8a96e' }}>MAVERICK</span>
        <span style={{ fontFamily: 'var(--font-dm-mono)', fontSize: '11px', color: '#5c5a57', marginLeft: '8px', letterSpacing: '1px' }}>REGISTRY</span>
      </Link>
      <p style={{ fontFamily: 'var(--font-bebas)', fontSize: '42px', letterSpacing: '2px', color: '#f0ede8', marginTop: '28px' }}>CONTACT US</p>
    </div>
  )

  if (state === 'sent') {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px' }}>
        <div style={{ width: '100%', maxWidth: '440px', textAlign: 'center' }}>
          {header}
          <p style={{ color: '#9e9b96', fontSize: '14px', lineHeight: 1.7, fontFamily: 'var(--font-dm-mono)' }}>
            Thank you. Your message has been sent.{replyEmail || signedIn ? ' We will reply by email if needed.' : ''}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px' }}>
      <div style={{ width: '100%', maxWidth: '440px' }}>
        {header}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={labelStyle}>Topic</label>
            <select value={topic} onChange={e => setTopic(e.target.value)} style={inputStyle}>
              {TOPICS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>

          {guide ? (
            <div style={{ border: '1px solid rgba(200,169,110,0.25)', background: 'rgba(200,169,110,0.05)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p style={{ color: '#c9c6c0', fontSize: '14px', lineHeight: 1.7 }}>
                {forGuitar
                  ? 'Registering a guitar is done with a free account, so your entry is linked to your username and you can follow its progress.'
                  : 'Contributions are made from your account, so we know who to credit and can keep in touch about your material.'}
              </p>
              {!targetOpen && (
                <p style={{ color: '#9e9b96', fontSize: '12px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.6 }}>
                  {forGuitar ? 'Guitar submissions' : 'Contributions'} are currently closed while we get ready. Please check back soon.
                </p>
              )}
              {signedIn ? (
                targetOpen && <div><Link href={targetPath} style={buttonLink}>{targetLabel}</Link></div>
              ) : (
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {registrationOpen && <Link href="/register" style={buttonLink}>Create an account</Link>}
                  <Link href={`/login?next=${targetOpen ? targetPath : '/profile'}`} style={registrationOpen ? ghostLink : buttonLink}>Sign in</Link>
                </div>
              )}
              {!signedIn && !registrationOpen && (
                <p style={{ color: '#9e9b96', fontSize: '12px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.6 }}>New accounts are currently closed.</p>
              )}
              <p style={{ color: '#5c5a57', fontSize: '12px', fontFamily: 'var(--font-dm-mono)' }}>
                Have a question about it instead? Choose <button type="button" onClick={() => setTopic('general')} style={{ ...linkStyle, background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}>General question</button>.
              </p>
            </div>
          ) : (
            <>
          {aboutAccount && (
            <div>
              <label style={labelStyle}>{topic === 'report_user' ? 'Username of the member (required)' : 'Your account username (required)'}</label>
              <input value={aboutUsername} onChange={e => setAboutUsername(e.target.value)} required maxLength={30}
                autoComplete="off" spellCheck={false} style={inputStyle} />
              <p style={{ color: '#5c5a57', fontSize: '12px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.6, marginTop: '8px' }}>
                {topic === 'report_user'
                  ? 'Tell us what happened and include links or details that help us check. We use this only to review the report, and we may not be able to tell you the outcome.'
                  : 'Use this for a deletion request if you cannot sign in, or to appeal a suspension, ban or scheduled deletion. We only act on requests we can match to the email address on the account.'}
              </p>
            </div>
          )}
          <div>
            <label style={labelStyle}>Message</label>
            <textarea
              value={message} onChange={e => setMessage(e.target.value)}
              required minLength={10} maxLength={4000} rows={7}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>

          {signedIn ? (
            <p style={{ color: '#5c5a57', fontSize: '12px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.6 }}>
              You&apos;re signed in, so we&apos;ll reply to the email on your account.
            </p>
          ) : (
            <div>
              <label style={labelStyle}>{emailRequired ? 'Email address on the account (required)' : "Your email (only if you'd like a reply)"}</label>
              <input type="email" value={replyEmail} onChange={e => setReplyEmail(e.target.value)} required={emailRequired} autoComplete="email" style={inputStyle} />
            </div>
          )}

          {/* Honeypot: off-screen, not focusable, ignored by people */}
          <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}>
            <label>Website <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label>
          </div>

          <TurnstileWidget onToken={setCaptcha} resetSignal={captchaReset} />

          {error && <p style={{ color: '#c0392b', fontSize: '13px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.5 }}>{error}</p>}

          <button
            type="submit"
            disabled={state === 'sending' || (TURNSTILE_ENABLED && !captcha)}
            style={{
              background: state === 'sending' ? '#8b6e3f' : '#c8a96e', color: '#000', fontFamily: 'var(--font-dm-mono)',
              fontSize: '12px', fontWeight: 500, letterSpacing: '1px', padding: '11px 24px', border: 'none', width: '100%',
              cursor: state === 'sending' ? 'not-allowed' : 'pointer', opacity: state === 'sending' ? 0.7 : 1,
            }}
          >
            {state === 'sending' ? 'SENDING…' : 'SEND MESSAGE'}
          </button>

          <p style={{ color: '#5c5a57', fontSize: '11px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.6, textAlign: 'center' }}>
            Please don&apos;t include personal details you don&apos;t want us to hold.
          </p>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
