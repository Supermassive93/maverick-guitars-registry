'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createSupabaseBrowserClient } from '@/lib/supabase-browser'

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

export default function ResetPasswordPage() {
  const router = useRouter()
  const [ready, setReady] = useState<'checking' | 'ok' | 'none'>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    createSupabaseBrowserClient().auth.getUser().then(({ data }) => setReady(data.user ? 'ok' : 'none'))
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return }
    if (password !== confirm) { setError('Passwords do not match.'); return }

    setLoading(true)
    const supabase = createSupabaseBrowserClient()
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setError(updateError.message)
      setLoading(false)
      return
    }
    router.replace('/profile')
    router.refresh()
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px' }}>
      <div style={{ width: '100%', maxWidth: '360px' }}>
        <Header subtitle="Choose a new password" />

        {ready === 'checking' && (
          <p style={{ color: '#5c5a57', fontSize: '13px', fontFamily: 'var(--font-dm-mono)', textAlign: 'center' }}>Loading…</p>
        )}

        {ready === 'none' && (
          <p style={{ color: '#9e9b96', fontSize: '14px', lineHeight: 1.7, fontFamily: 'var(--font-dm-mono)', textAlign: 'center' }}>
            This reset link is invalid or has expired.{' '}
            <Link href="/forgot-password" style={{ color: '#c8a96e' }}>Request a new one</Link>.
          </p>
        )}

        {ready === 'ok' && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={labelStyle}>New password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Confirm new password</label>
              <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" style={inputStyle} />
            </div>
            {error && <p style={{ color: '#c0392b', fontSize: '13px', fontFamily: 'var(--font-dm-mono)', lineHeight: 1.5 }}>{error}</p>}
            <button type="submit" disabled={loading} style={buttonStyle(loading)}>
              {loading ? 'SAVING…' : 'SET NEW PASSWORD'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
