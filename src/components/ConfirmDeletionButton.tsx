'use client'

import { useState } from 'react'
import Link from 'next/link'

const mono = { fontFamily: 'var(--font-dm-mono)' } as const

export default function ConfirmDeletionButton({ token }: { token: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [due, setDue] = useState<string | null>(null)

  async function confirm() {
    setState('busy')
    const res = await fetch('/api/account/delete/confirm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setState('error'); setMessage(data.error ?? 'Something went wrong.'); return }
    setDue(data.due ?? null); setState('done')
  }

  if (state === 'done') {
    return (
      <div style={{ ...mono, fontSize: '13px', color: '#f0ede8', lineHeight: 1.7 }}>
        <p>Your account is scheduled for deletion{due ? ` on ${new Date(due).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ' in 7 days'}.</p>
        <p style={{ color: '#a09d98', marginTop: '8px' }}>Changed your mind? Sign in and press &ldquo;Cancel deletion&rdquo; on your profile at any time before then.</p>
        <p style={{ marginTop: '16px' }}><Link href="/profile" style={{ color: '#c8a96e' }}>Go to your profile →</Link></p>
      </div>
    )
  }

  return (
    <div style={{ ...mono, fontSize: '13px', color: '#a09d98', lineHeight: 1.7 }}>
      <p>
        Pressing the button starts a 7-day grace period. After that your account and sign-in details are permanently erased.
        Guitars you registered stay in the registry but are no longer linked to you. You can cancel at any time during the 7 days.
      </p>
      {!/^[0-9a-f]{64}$/.test(token) && <p style={{ color: '#c0392b', marginTop: '12px' }}>This link looks incomplete. Please use the link from your email.</p>}
      {state === 'error' && <p style={{ color: '#c0392b', marginTop: '12px' }}>{message}</p>}
      <button onClick={confirm} disabled={state === 'busy' || !/^[0-9a-f]{64}$/.test(token)}
        style={{ ...mono, marginTop: '20px', fontSize: '12px', padding: '10px 18px', cursor: 'pointer', background: 'rgba(192,57,43,0.12)', border: '1px solid rgba(192,57,43,0.4)', color: '#e07366', opacity: state === 'busy' ? 0.5 : 1 }}>
        {state === 'busy' ? 'Confirming…' : 'Yes, schedule my account for deletion'}
      </button>
    </div>
  )
}
