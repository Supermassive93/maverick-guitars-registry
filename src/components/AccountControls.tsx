'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseBrowserClient } from '@/lib/supabase-browser'

type Account = {
  id: string; username: string | null; email: string; role: string; account_status: 'active' | 'suspended' | 'banned'
  can_submit: boolean; can_contribute: boolean; can_upload: boolean
  deletion_scheduled_for: string | null; created_at: string
}
type LogRow = { id: string; created_at: string; action: string; reason_code: string; note: string; note_redacted_at: string | null }

const REASONS: { value: string; label: string }[] = [
  { value: 'rules_violation', label: 'Site rules violation' },
  { value: 'spam_or_abuse', label: 'Spam or abuse' },
  { value: 'illegal_content', label: 'Illegal content' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'appeal_upheld', label: 'Appeal upheld / reversal' },
  { value: 'other', label: 'Other' },
]

const DEL_REASONS: { value: string; label: string }[] = [
  { value: 'enforced_after_ban', label: 'Admin enforced deletion following ban' },
  { value: 'enforced_rules_violation', label: 'Admin enforced deletion - site rules violation' },
  { value: 'user_requested_gdpr', label: 'User requested GDPR deletion (e.g. by email)' },
  { value: 'illegal_content', label: 'Illegal content (purge only, after authorities)' },
  { value: 'other', label: 'Other' },
]

const mono = { fontFamily: 'var(--font-dm-mono)' } as const
const STATUS_STYLE = {
  active: { color: '#4ade80', bg: 'rgba(74,222,128,0.1)' },
  suspended: { color: '#c8a96e', bg: 'rgba(200,169,110,0.12)' },
  banned: { color: '#c0392b', bg: 'rgba(192,57,43,0.12)' },
} as const

const btn = (danger = false, disabled = false) => ({
  ...mono, fontSize: '11px', padding: '8px 14px', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
  background: danger ? 'rgba(192,57,43,0.12)' : 'rgba(200,169,110,0.08)',
  border: `1px solid ${danger ? 'rgba(192,57,43,0.4)' : 'rgba(200,169,110,0.3)'}`,
  color: danger ? '#e07366' : '#c8a96e',
}) as const

const field = { ...mono, fontSize: '12px', background: '#0e0e0e', color: '#f0ede8', border: '1px solid rgba(255,255,255,0.12)', padding: '8px 10px', width: '100%' } as const

export default function AccountControls() {
  // Generated DB types lag the schema, so this uses an untyped client
  const [db] = useState(() => createSupabaseBrowserClient() as unknown as SupabaseClient)
  const [search, setSearch] = useState('')
  const [accounts, setAccounts] = useState<Account[]>([])
  const [held, setHeld] = useState<Set<string>>(new Set())
  const [log, setLog] = useState<LogRow[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)

  // action form state (one account open at a time)
  const [reason, setReason] = useState('rules_violation')
  const [note, setNote] = useState('')
  const [locks, setLocks] = useState({ can_submit: true, can_contribute: true, can_upload: true })
  const [busy, setBusy] = useState(false)
  const [delReason, setDelReason] = useState('enforced_after_ban')
  const [purgeCode, setPurgeCode] = useState('')

  // Fetch only (no state), so the first load can run inside an effect without setting state synchronously
  const fetchAll = useCallback((q: string) => Promise.all([
    db.rpc('admin_list_accounts', { p_search: q || null }),
    db.from('admin_actions').select('id, created_at, action, reason_code, note, note_redacted_at').order('created_at', { ascending: false }).limit(15),
    db.rpc('admin_list_holds'),
  ]), [db])

  const apply = useCallback(([accs, rows, holds]: Awaited<ReturnType<typeof fetchAll>>) => {
    setHeld(new Set(((holds.data ?? []) as { user_id: string | null }[]).flatMap(h => (h.user_id ? [h.user_id] : []))))
    if (accs.error) setMessage({ text: accs.error.message, ok: false })
    setAccounts((accs.data ?? []) as Account[])
    setLog((rows.data ?? []) as LogRow[])
    setLoading(false)
  }, [])

  const load = useCallback((q: string) => { setLoading(true); fetchAll(q).then(apply) }, [fetchAll, apply])

  useEffect(() => {
    let live = true
    fetchAll('').then(r => { if (live) apply(r) })
    return () => { live = false }
  }, [fetchAll, apply])

  function openAccount(a: Account) {
    if (openId === a.id) { setOpenId(null); return }
    setOpenId(a.id); setNote(''); setReason('rules_violation'); setDelReason('enforced_after_ban'); setPurgeCode(''); setMessage(null)
    setLocks({ can_submit: a.can_submit, can_contribute: a.can_contribute, can_upload: a.can_upload })
  }

  async function run(label: string, call: () => PromiseLike<{ error: { message: string } | null }>) {
    if (!note.trim()) { setMessage({ text: 'A note explaining the action is required.', ok: false }); return }
    setBusy(true); setMessage(null)
    const { error } = await call()
    setBusy(false)
    if (error) { setMessage({ text: error.message, ok: false }); return }
    setMessage({ text: `${label} done and logged.`, ok: true })
    setOpenId(null); setNote('')
    load(search)
  }

  const setStatus = (a: Account, status: string, label: string) => {
    if (status === 'banned' && !window.confirm(`Ban ${a.username ?? a.email}? They will be signed out and unable to sign in.`)) return
    return run(label, () => db.rpc('admin_set_account_status', { p_target: a.id, p_status: status, p_reason: reason, p_note: note }))
  }
  const saveLocks = (a: Account) =>
    run('Restrictions saved', () => db.rpc('admin_set_restrictions', {
      p_target: a.id, p_can_submit: locks.can_submit, p_can_contribute: locks.can_contribute, p_can_upload: locks.can_upload,
      p_reason: reason, p_note: note,
    }))


  async function adminPost(url: string, label: string, body: Record<string, unknown>) {
    if (!note.trim()) { setMessage({ text: 'A note explaining the action is required.', ok: false }); return }
    setBusy(true); setMessage(null)
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, note }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setMessage({ text: data.error ?? 'Something went wrong.', ok: false }); return }
    setMessage({ text: data.emailed === false ? `${label} done and logged, but the notice email could not be sent.` : `${label} done and logged.`, ok: true })
    setOpenId(null); setNote(''); setPurgeCode('')
    load(search)
  }
  const scheduleDeletion = (a: Account) => {
    if (!window.confirm(`Schedule ${a.username ?? a.email} for deletion in 7 days? They will be emailed a notice.`)) return
    return adminPost('/api/admin/accounts/schedule-deletion', 'Deletion scheduled', { target: a.id, reason: delReason })
  }
  const cancelDeletion = (a: Account) =>
    run('Deletion cancelled', () => db.rpc('admin_cancel_deletion', { p_target: a.id, p_reason: delReason, p_note: note }))
  const purgeNow = (a: Account) => {
    if (!window.confirm(`PERMANENTLY DELETE ${a.username ?? a.email} now? There is no notice and no undo.`)) return
    return adminPost('/api/admin/accounts/purge', 'Account purged', { target: a.id, reason: delReason, code: purgeCode })
  }

  return (
    <div>
      <form onSubmit={e => { e.preventDefault(); load(search) }} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by username or email" style={field} />
        <button type="submit" style={btn()}>Search</button>
      </form>

      {message && (
        <p style={{ ...mono, fontSize: '11px', color: message.ok ? '#4ade80' : '#c0392b', marginBottom: '12px' }}>{message.text}</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'rgba(255,255,255,0.06)' }}>
        {loading && <p style={{ ...mono, fontSize: '11px', color: '#5c5a57', padding: '14px 16px', background: '#161616' }}>Loading…</p>}
        {!loading && accounts.length === 0 && (
          <p style={{ ...mono, fontSize: '11px', color: '#5c5a57', padding: '14px 16px', background: '#161616' }}>No accounts found.</p>
        )}
        {accounts.map(a => {
          const s = STATUS_STYLE[a.account_status]
          const protectedAcc = a.role === 'super_admin'
          const open = openId === a.id
          return (
            <div key={a.id} style={{ background: '#161616' }}>
              <button onClick={() => !protectedAcc && openAccount(a)} disabled={protectedAcc}
                style={{ all: 'unset', boxSizing: 'border-box', width: '100%', cursor: protectedAcc ? 'default' : 'pointer', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ ...mono, fontSize: '12px', color: '#f0ede8' }}>{a.username ?? '(no username)'} <span style={{ color: '#5c5a57' }}>· {a.email}</span></p>
                  <p style={{ ...mono, fontSize: '10px', color: '#5c5a57', marginTop: '2px' }}>
                    {a.role === 'super_admin' ? 'Super admin (cannot be moderated here)' : `Joined ${new Date(a.created_at).toLocaleDateString('en-GB')}`}
                    {held.has(a.id) ? ' · LEGAL HOLD (cannot be erased)' : ''}
                    {a.deletion_scheduled_for ? ` · deletion scheduled ${new Date(a.deletion_scheduled_for).toLocaleDateString('en-GB')}` : ''}
                    {a.account_status === 'active' && (!a.can_submit || !a.can_contribute || !a.can_upload) ? ' · restricted' : ''}
                  </p>
                </div>
                <span style={{ ...mono, fontSize: '9px', letterSpacing: '1px', textTransform: 'uppercase', color: s.color, background: s.bg, padding: '2px 6px' }}>{a.account_status}</span>
              </button>

              {open && (
                <div style={{ padding: '4px 16px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                    {(['can_submit', 'can_contribute', 'can_upload'] as const).map(k => (
                      <label key={k} style={{ ...mono, fontSize: '11px', color: '#f0ede8', display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <input type="checkbox" checked={locks[k]} onChange={e => setLocks(p => ({ ...p, [k]: e.target.checked }))} />
                        {k === 'can_submit' ? 'Can submit guitars' : k === 'can_contribute' ? 'Can contribute' : 'Can upload photos'}
                      </label>
                    ))}
                  </div>
                  <select value={reason} onChange={e => setReason(e.target.value)} style={field}>
                    {REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} style={{ ...field, resize: 'vertical' }}
                    placeholder="Required note for the audit log (reasoning, what was reported, etc.). Do not paste personal details you do not need." />
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button disabled={busy} onClick={() => saveLocks(a)} style={btn(false, busy)}>Save restrictions</button>
                    {a.account_status !== 'suspended' && a.account_status !== 'banned' && (
                      <button disabled={busy} onClick={() => setStatus(a, 'suspended', 'Suspended')} style={btn(true, busy)}>Suspend</button>
                    )}
                    {a.account_status !== 'banned' && (
                      <button disabled={busy} onClick={() => setStatus(a, 'banned', 'Banned')} style={btn(true, busy)}>Ban</button>
                    )}
                    {a.account_status !== 'active' && (
                      <button disabled={busy} onClick={() => setStatus(a, 'active', a.account_status === 'banned' ? 'Unbanned' : 'Reinstated')} style={btn(false, busy)}>
                        {a.account_status === 'banned' ? 'Unban' : 'Reinstate'}
                      </button>
                    )}
                  </div>
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <p style={{ ...mono, fontSize: '10px', color: '#5c5a57', letterSpacing: '2px', textTransform: 'uppercase' }}>Deletion</p>
                    <select value={delReason} onChange={e => setDelReason(e.target.value)} style={field}>
                      {DEL_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    {a.deletion_scheduled_for ? (
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ ...mono, fontSize: '11px', color: '#c8a96e' }}>Scheduled for {new Date(a.deletion_scheduled_for).toLocaleDateString('en-GB')}</span>
                        <button disabled={busy} onClick={() => cancelDeletion(a)} style={btn(false, busy)}>Cancel deletion</button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button disabled={busy} onClick={() => scheduleDeletion(a)} style={btn(true, busy)}>Schedule deletion (7-day notice)</button>
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input value={purgeCode} onChange={e => setPurgeCode(e.target.value)} inputMode="numeric" maxLength={7} placeholder="Fresh 2FA code" style={{ ...field, width: '160px' }} />
                      <button disabled={busy || purgeCode.replace(/\s/g, '').length !== 6} onClick={() => purgeNow(a)} style={btn(true, busy || purgeCode.replace(/\s/g, '').length !== 6)}>Purge now (immediate)</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <p style={{ ...mono, fontSize: '10px', color: '#5c5a57', letterSpacing: '2px', textTransform: 'uppercase', margin: '32px 0 10px' }}>Recent actions</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'rgba(255,255,255,0.06)' }}>
        {log.length === 0 && <p style={{ ...mono, fontSize: '11px', color: '#5c5a57', padding: '12px 16px', background: '#161616' }}>Nothing logged yet.</p>}
        {log.map(r => (
          <div key={r.id} style={{ background: '#161616', padding: '10px 16px' }}>
            <p style={{ ...mono, fontSize: '11px', color: '#f0ede8' }}>
              {r.action} <span style={{ color: '#5c5a57' }}>· {r.reason_code} · {new Date(r.created_at).toLocaleString('en-GB')}</span>
            </p>
            <p style={{ ...mono, fontSize: '10px', color: '#5c5a57', marginTop: '2px' }}>{r.note_redacted_at ? '[note redacted]' : r.note}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
