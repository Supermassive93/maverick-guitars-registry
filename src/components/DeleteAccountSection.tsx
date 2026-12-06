'use client'

import { useState } from 'react'
import Link from 'next/link'

const mono = { fontFamily: 'var(--font-dm-mono)' } as const
const field = { ...mono, fontSize: '12px', background: '#0e0e0e', color: '#f0ede8', border: '1px solid rgba(255,255,255,0.12)', padding: '8px 10px', width: '100%', maxWidth: '320px' } as const
const btn = (danger: boolean, disabled = false) => ({
  ...mono, fontSize: '11px', padding: '8px 14px', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
  background: danger ? 'rgba(192,57,43,0.12)' : 'rgba(200,169,110,0.08)',
  border: `1px solid ${danger ? 'rgba(192,57,43,0.4)' : 'rgba(200,169,110,0.3)'}`, color: danger ? '#e07366' : '#c8a96e',
}) as const

const REASONS = [
  { value: 'no_answer', label: 'Prefer not to say' },
  { value: 'sold_guitar', label: 'I sold my Maverick' },
  { value: 'privacy_request', label: 'Privacy or data request' },
  { value: 'not_using', label: 'Not using the site' },
  { value: 'other', label: 'Other' },
]

type Props = { scheduledFor: string | null; initiatedBy: 'self' | 'admin' | null; hasMfa: boolean }

export default function DeleteAccountSection({ scheduledFor, initiatedBy, hasMfa }: Props) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('no_answer')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [scheduled, setScheduled] = useState(scheduledFor)

  async function post(url: string, body?: unknown) {
    setBusy(true); setError('')
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setError(data.error ?? 'Something went wrong.'); return false }
    return true
  }

  const dueText = scheduled ? new Date(scheduled).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

  return (
    <div style={{ marginTop: '32px', paddingTop: '24px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
      <p style={{ ...mono, fontSize: '10px', color: '#5c5a57', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '16px' }}>Delete account</p>

      {scheduled ? (
        <div style={{ ...mono, fontSize: '12px', color: '#f0ede8', lineHeight: 1.7 }}>
          <p>Your account is scheduled for deletion on <strong>{dueText}</strong>.</p>
          {initiatedBy === 'admin' ? (
            <p style={{ color: '#a09d98', marginTop: '6px' }}>
              This was started by an administrator. If you think it is a mistake, you can appeal through the <Link href="/contact" style={{ color: '#c8a96e' }}>contact form</Link> before that date.
            </p>
          ) : (
            <button disabled={busy} style={{ ...btn(false, busy), marginTop: '10px' }}
              onClick={async () => { if (await post('/api/account/delete/cancel')) setScheduled(null) }}>
              Cancel deletion
            </button>
          )}
        </div>
      ) : sent ? (
        <p style={{ ...mono, fontSize: '12px', color: '#f0ede8', lineHeight: 1.7 }}>
          We have emailed you a confirmation link. Open it while signed in to start the 7-day grace period. Nothing is deleted until you confirm.
        </p>
      ) : !open ? (
        <div>
          <p style={{ ...mono, fontSize: '12px', color: '#a09d98', marginBottom: '12px', lineHeight: 1.6 }}>
            You can permanently delete your account. There is a 7-day grace period and you can cancel any time before it ends.
            Guitars you registered stay in the registry but are no longer linked to you.
          </p>
          <button style={btn(true)} onClick={() => setOpen(true)}>Delete my account…</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ ...mono, fontSize: '11px', color: '#a09d98' }}>
            Why are you leaving? (optional, anonymous)
            <select value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, display: 'block', marginTop: '6px' }}>
              {REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          {hasMfa && (
            <label style={{ ...mono, fontSize: '11px', color: '#a09d98' }}>
              Authenticator code
              <input value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" style={{ ...field, display: 'block', marginTop: '6px' }} />
            </label>
          )}
          {error && <p style={{ ...mono, fontSize: '11px', color: '#c0392b' }}>{error}</p>}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button disabled={busy} style={btn(true, busy)}
              onClick={async () => { if (await post('/api/account/delete/request', { reason, code })) setSent(true) }}>
              {busy ? 'Sending…' : 'Email me a confirmation link'}
            </button>
            <button disabled={busy} style={btn(false, busy)} onClick={() => { setOpen(false); setError('') }}>Never mind</button>
          </div>
        </div>
      )}
      {scheduled && error && <p style={{ ...mono, fontSize: '11px', color: '#c0392b', marginTop: '8px' }}>{error}</p>}
    </div>
  )
}
