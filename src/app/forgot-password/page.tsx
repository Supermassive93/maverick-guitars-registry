'use client'

import { useState } from 'react'
import Link from 'next/link'
import TurnstileWidget, { TURNSTILE_ENABLED } from '@/components/TurnstileWidget'

const inputStyle: React.CSSProperties = {
  width: '100%',
  background: '#1e1e1e',
  border: '1px solid rgba(255,255,255,0.12)',
  padding: '10px 12px',
  color: '#f0ede8',
  fontSize: '14px',
  fontFamily: 'var(--font-dm-sans)',
  outline: 'none',
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  color: '#9e9b96',
  fontFamily: 'var(--font-dm-mono)',
  marginBottom: '6px',
  letterSpacing: '0.5px',
}

const buttonStyle = (disabled: boolean): React.CSSProperties => ({
  background: disabled ? '#8b6e3f' : '#c8a96e',
  color: '#000',
  fontFamily: 'var(--font-dm-mono)',
  fontSize: '12px', fontWeight: 500, letterSpacing: '1px',
  padding: '11px 24px', border: 'none', width: '100%',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.7 : 1,
})

function Header({ subtitle }: { subtitle: string }) {
  return (
    <div style={{ marginBottom: '40px', textAlign: 'center' }}>
      <Link href="/" style={{ textDecoration: 'none' }}>
        <span style={{ fontFamily: 'var(--font-bebas)', fontSize: '24px', letterSpacing: '3px', color: '#c8a96e' }}>MAVERICK</span>
        <span style={{ fontFamily: 'var(--font-dm-mono)', fontSize: '11px', color: '#5c5a57', marginLeft: '8px', letterSpacing: '1px' }}>REGISTRY</span>
      </Link>
      <p style={{ color: '#5c5a57', fontSize: '13px', fontFamily: 'var(--font-dm-mono)', marginTop: '8px', letterSpacing: '0.5px' }}>{subtitle}</p>
    </div>
  )
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const res = await fetch('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, captchaToken: captcha }),
    })
    if (res.ok) {
      setSent(true)
    } else {
      const data = await res.json().catch(() => null)
      setError(data?.error ?? 'Something went wrong. Please try again.')
      setCaptchaReset(n => n + 1)
    }
    setLoading(false)
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px' }}>
      <div style={{ width: '100%', maxWidth: '360px' }}>
        <Header subtitle="Reset your password" />

        {sent ? (
          <p style={{ color: '#9e9b96', fontSize: '14px', lineHeight: 1.7, fontFamily: 'var(--font-dm-mono)', textAlign: 'center' }}>
            If an account exists for that address, we&apos;ve sent a link to reset your password. Check your inbox (and spam folder).
          </p>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={labelStyle}>Email address</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" style={inputStyle} />
            </div>
            <TurnstileWidget onToken={setCaptcha} resetSignal={captchaReset} />
            {error && <p style={{ color: '#c0392b', fontSize: '13px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.5 }}>{error}</p>}
            <button type="submit" disabled={loading || (TURNSTILE_ENABLED && !captcha)} style={buttonStyle(loading)}>
              {loading ? 'SENDING…' : 'SEND RESET LINK'}
            </button>
          </form>
        )}

        <p style={{ textAlign: 'center', color: '#5c5a57', fontSize: '13px', fontFamily: 'var(--font-dm-mono)', marginTop: '24px' }}>
          <Link href="/login" style={{ color: '#9e9b96', textDecoration: 'underline', textUnderlineOffset: '3px' }}>Back to sign in</Link>
        </p>
      </div>
    </div>
  )
}
