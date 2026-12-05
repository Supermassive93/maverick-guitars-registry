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
  { value: 'other', label: 'Something else' },
]

export default function ContactForm({ signedIn }: { signedIn: boolean }) {
  const [topic, setTopic] = useState('general')
  const [message, setMessage] = useState('')
  const [replyEmail, setReplyEmail] = useState('')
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
        body: JSON.stringify({ topic, message, replyEmail, website, captchaToken: captcha }),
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
              <label style={labelStyle}>Your email (only if you&apos;d like a reply)</label>
              <input type="email" value={replyEmail} onChange={e => setReplyEmail(e.target.value)} autoComplete="email" style={inputStyle} />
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
        </form>
      </div>
    </div>
  )
}
