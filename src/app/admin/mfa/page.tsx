'use client'

import { useEffect, useRef, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { safeNext } from '@/lib/safe-redirect'
import { createSupabaseBrowserClient } from '@/lib/supabase-browser'

type Mode = 'loading' | 'enroll' | 'verify'

function MfaForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextUrl = safeNext(searchParams.get('next'), '/admin')
  const [mode, setMode] = useState<Mode>('loading')
  const [factorId, setFactorId] = useState('')
  const [qr, setQr] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const started = useRef(false) // React dev mode runs effects twice; only enrol once per page load

  useEffect(() => {
    if (started.current) return
    started.current = true
    async function init() {
      const supabase = createSupabaseBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/admin/login'); return }

      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal?.currentLevel === 'aal2') { router.replace(nextUrl); return }

      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
      if (listError) { setError(listError.message); return }

      const verified = factors?.totp?.[0] // listFactors().totp only contains VERIFIED factors
      if (verified) {
        setFactorId(verified.id)
        setMode('verify')
        return
      }

      // No verified factor yet: clear any abandoned half-finished enrolments, then start a fresh one.
      for (const f of factors?.all ?? []) {
        if (f.factor_type === 'totp' && f.status === 'unverified') {
          await supabase.auth.mfa.unenroll({ factorId: f.id })
        }
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'Maverick Guitars Registry',
        friendlyName: `Authenticator ${new Date().toISOString()}`,
      })
      if (enrollError || !data) { setError(enrollError?.message ?? 'Could not start 2FA setup.'); return }
      setFactorId(data.id)
      setQr(data.totp.qr_code)
      setSecret(data.totp.secret)
      setMode('enroll')
    }
    init()
  }, [router, nextUrl])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const supabase = createSupabaseBrowserClient()
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() })
    if (verifyError) {
      setError('That code was not accepted. Check the 6 digits and try again.')
      setCode('')
      setBusy(false)
      return
    }
    router.replace(nextUrl)
    router.refresh()
  }

  async function signOut() {
    const supabase = createSupabaseBrowserClient()
    await supabase.auth.signOut()
    router.replace('/admin/login')
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="font-mono text-2xl font-bold text-white">MGR<span className="text-red-500">.</span></p>
          <p className="text-zinc-500 text-sm mt-2">
            {mode === 'enroll' ? 'Set up two-factor authentication' : 'Two-factor authentication'}
          </p>
        </div>

        {mode === 'loading' && !error && <p className="text-zinc-500 text-sm text-center">Loading…</p>}

        {mode === 'enroll' && (
          <div className="space-y-4 mb-6">
            <p className="text-zinc-400 text-sm">
              1. Open Microsoft Authenticator and add an account (choose “Other account”), then scan this QR code.
            </p>
            {qr && (
              // eslint-disable-next-line @next/next/no-img-element, no-restricted-syntax
              <img src={qr} alt="2FA QR code" className="mx-auto bg-white p-2 rounded" width={200} height={200} />
            )}
            <p className="text-zinc-400 text-sm">
              Can’t scan? Enter this key manually. <span className="text-white">Save it in your password manager as a backup</span> — it lets you re-add the account on a new phone.
            </p>
            <p className="font-mono text-xs text-zinc-200 break-all bg-zinc-900 border border-zinc-700 rounded p-2 select-all">{secret}</p>
            <p className="text-zinc-400 text-sm">2. Enter the 6-digit code it shows to finish.</p>
          </div>
        )}

        {mode !== 'loading' && (
          <form onSubmit={submit} className="space-y-4">
            {mode === 'verify' && (
              <p className="text-zinc-400 text-sm">Enter the 6-digit code from Microsoft Authenticator.</p>
            )}
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
              required
              autoFocus
              placeholder="123456"
              className="w-full bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-white text-center tracking-widest text-lg focus:outline-none focus:border-zinc-500"
            />
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="w-full bg-white text-zinc-950 font-medium py-2 rounded text-sm hover:bg-zinc-200 transition-colors disabled:opacity-50"
            >
              {busy ? 'Checking…' : mode === 'enroll' ? 'Finish setup' : 'Verify'}
            </button>
          </form>
        )}

        {mode === 'loading' && error && <p className="text-red-400 text-sm text-center">{error}</p>}

        <button onClick={signOut} className="mt-6 w-full text-sm text-zinc-500 hover:text-zinc-300 transition-colors">
          Cancel and sign out
        </button>
      </div>
    </div>
  )
}

export default function AdminMfaPage() {
  return (
    <Suspense>
      <MfaForm />
    </Suspense>
  )
}
