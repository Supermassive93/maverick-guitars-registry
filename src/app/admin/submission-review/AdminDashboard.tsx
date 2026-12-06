'use client'

import { useState } from 'react'
import { TilePhoto } from '@/components/Photo'
import { isPendingRef } from '@/lib/pending-images'
import type { Guitar, RefMap } from '@/lib/types'
import { getModelName } from '@/lib/types'
import { r } from '@/lib/ref-values'
import { createSupabaseBrowserClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'

interface Props {
  pending: Guitar[]
  recent: Guitar[]
  refMap: RefMap
  held: string[]
}

function formatMgrId(id: number) {
  return `MGR-${String(id).padStart(5, '0')}`
}

function Row({ label, value }: { label: string; value?: string | number | string[] | null }) {
  if (!value && value !== 0) return null
  const display = Array.isArray(value) ? value.join(', ') : String(value)
  return (
    <div className="flex gap-3 text-sm">
      <span className="text-zinc-500 shrink-0 w-44">{label}</span>
      <span className="text-zinc-200">{display}</span>
    </div>
  )
}

function GuitarPanel({ guitar, refMap, held, onAction }: { guitar: Guitar; refMap: RefMap; held: boolean; onAction: () => void }) {
  const [open, setOpen] = useState(false)
  const [holdNote, setHoldNote] = useState('')
  const [adminNotes, setAdminNotes] = useState(guitar.admin_notes ?? '')
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState('')

  // Quarantine = ban the member + legal hold on the account and this submission (nothing can be approved, rejected or deleted).
  // Photos stay exactly where they are. See docs-private/runbooks/ABUSE-RUNBOOK.md.
  async function quarantine(release: boolean) {
    if (!holdNote.trim()) { setMsg('A note is required.'); return }
    if (!release && !window.confirm('Quarantine this submission? The member is banned immediately and nothing about them or this submission can be deleted until you release the hold.')) return
    setLoading(true)
    const supabase = createSupabaseBrowserClient() as unknown as SupabaseClient
    const { error } = release
      ? await supabase.rpc('admin_release_hold', { p_target: guitar.user_id ?? null, p_guitar: guitar.id, p_note: holdNote })
      : await supabase.rpc('admin_quarantine', { p_target: guitar.user_id ?? null, p_guitar: guitar.id, p_note: holdNote })
    setLoading(false)
    if (error) { setMsg('Error: ' + error.message); return }
    setHoldNote(''); setMsg(release ? 'Hold released.' : 'Quarantined. The member is banned and the submission is on hold.')
    setTimeout(onAction, 800)
  }

  async function act(status: 'Approved' | 'Rejected') {
    setLoading(true)
    // Photos wait in private storage: publish them before approving, so an approved guitar never points at a private photo
    if (status === 'Approved') {
      const res = await fetch('/api/admin/guitars/publish-images', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guitarId: guitar.id }) })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setMsg('Photos could not be published, so nothing was approved: ' + (d.error ?? res.status))
        setLoading(false)
        return
      }
    }
    const supabase = createSupabaseBrowserClient()
    const { error } = await supabase
      .from('guitars')
      .update({
        status,
        admin_notes: adminNotes || null,
        date_approved: status === 'Approved' ? new Date().toISOString() : null,
        verified_by: 'Admin',
      } as never)
      .eq('id', guitar.id)

    if (error) {
      setMsg('Error: ' + error.message)
    } else {
      if (status === 'Rejected') {
        // Delete the rejected submission's private photos
        await fetch('/api/admin/guitars/discard-images', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guitarId: guitar.id }) })
      }
      setMsg(status === 'Approved' ? 'Approved ✓' : 'Rejected ✗')
      setTimeout(onAction, 800)
    }
    setLoading(false)
  }

  return (
    <div className="border border-zinc-800 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-zinc-900/50 transition-colors"
      >
        <div className="flex items-center gap-4">
          <span className="font-mono text-xs text-zinc-500">{formatMgrId(guitar.mgr_id)}</span>
          <span className="font-semibold text-white">{getModelName(guitar)}</span>
          {guitar.serial && <span className="text-zinc-400 text-sm font-mono">{guitar.serial}</span>}
          {guitar.generation && <span className="text-xs text-zinc-600">{r(refMap, guitar.generation) ?? guitar.generation}</span>}
        </div>
        <span className="text-zinc-600 text-xs">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="border-t border-zinc-800 px-5 py-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
            <Row label="Serial" value={guitar.serial} />
            <Row label="Serial status" value={guitar.serial_status} />
            <Row label="Model" value={getModelName(guitar)} />
            <Row label="Series" value={r(refMap, guitar.series)} />
            <Row label="Generation" value={r(refMap, guitar.generation)} />
            <Row label="Catalogue year" value={r(refMap, guitar.catalogue_year)} />
            <Row label="Finish type" value={r(refMap, guitar.finish_type)} />
            <Row label="Factory colour" value={r(refMap, guitar.factory_colour)} />
            <Row label="Custom Shop colour" value={guitar.custom_shop_colour} />
            <Row label="Body wood" value={r(refMap, guitar.body_wood)} />
            <Row label="Body shape" value={r(refMap, guitar.body_shape_analogue)} />
            <Row label="Pickup config" value={r(refMap, guitar.pickup_configuration)} />
            <Row label="Neck pickup" value={guitar.neck_pickup} />
            <Row label="Bridge pickup" value={guitar.bridge_pickup} />
            <Row label="Bridge" value={r(refMap, guitar.bridge_type)} />
            <Row label="Hardware colour" value={r(refMap, guitar.hardware_colour)} />
            <Row label="Headstock logo" value={r(refMap, guitar.headstock_logo)} />
            <Row label="Bridge logo" value={guitar.bridge_logo} />
            <Row label="Pickup surrounds" value={r(refMap, guitar.pickup_surrounds)} />
            <Row label="Neck binding" value={r(refMap, guitar.neck_binding)} />
            <Row label="Switch type" value={r(refMap, guitar.switch_type)} />
            <Row label="Switch knob" value={guitar.switch_knob} />
            <Row label="Potentiometers" value={r(refMap, guitar.potentiometers)} />
            <Row label="Whammy bar" value={guitar.whammy_bar} />
            <Row label="Neck construction" value={r(refMap, guitar.neck_construction)} />
            <Row label="Skunk stripe" value={r(refMap, guitar.skunk_stripe)} />
            <Row label="Headstock angle" value={guitar.headstock_break_angle != null ? `${guitar.headstock_break_angle}°` : null} />
            <Row label="Neck pitch" value={guitar.neck_pitch != null ? `${guitar.neck_pitch}mm` : null} />
            <Row label="Left handed" value={r(refMap, guitar.left_handed_available)} />
            <Row label="Source type" value={guitar.source_type} />
            <Row label="Last price" value={guitar.last_price != null ? `£${guitar.last_price}` : null} />
            <Row label="Submission notes" value={guitar.submission_notes} />
            <Row label="Source URL" value={guitar.source_url} />
            <div className="py-2">
              <p className="text-sm text-zinc-500 mb-2">Images</p>
              <div className="flex flex-wrap gap-2">
                {(guitar.image_urls ?? []).map((u, i) => {
                  const pending = isPendingRef(u)
                  const full = pending ? `/api/admin/pending-image?ref=${encodeURIComponent(u)}` : u
                  const thumb = pending ? `${full}&thumb=1` : u
                  return (
                    <a key={i} href={full} target="_blank" rel="noopener noreferrer" style={{ display: 'block', width: '96px', height: '96px' }}>
                      <TilePhoto thumbUrl={thumb} fullUrl={full} alt={`Submitted photo ${i + 1}`} />
                    </a>
                  )
                })}
                {!(guitar.image_urls ?? []).length && <span className="text-sm text-zinc-600">None</span>}
              </div>
            </div>
          </div>

          {held && (
            <div className="pt-4 border-t border-red-900 space-y-2">
              <p className="text-sm text-red-400 font-medium">QUARANTINED — legal hold. Do not approve, reject or delete. Follow the abuse runbook.</p>
              <textarea value={holdNote} onChange={e => setHoldNote(e.target.value)} rows={2} placeholder="Note for releasing the hold (required, goes in the audit log)"
                className="w-full bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-white text-sm focus:outline-none focus:border-zinc-500 resize-none" />
              {msg && <p className="text-sm text-zinc-400">{msg}</p>}
              <button onClick={() => quarantine(true)} disabled={loading} className="px-4 py-2 border border-zinc-600 text-zinc-300 text-sm rounded disabled:opacity-50">Release hold</button>
            </div>
          )}

          {guitar.status === 'Pending' && !held && (
            <div className="pt-4 border-t border-zinc-800 space-y-3">
              <div>
                <label className="block text-sm text-zinc-500 mb-1">Admin notes (optional)</label>
                <textarea
                  value={adminNotes}
                  onChange={e => setAdminNotes(e.target.value)}
                  rows={2}
                  placeholder="Internal notes — never shown publicly"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-white text-sm focus:outline-none focus:border-zinc-500 resize-none"
                />
              </div>
              {msg && <p className="text-sm text-zinc-400">{msg}</p>}
              <div className="flex gap-3">
                <button
                  onClick={() => act('Approved')}
                  disabled={loading}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white text-sm rounded font-medium transition-colors disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  onClick={() => act('Rejected')}
                  disabled={loading}
                  className="px-5 py-2 bg-zinc-700 hover:bg-zinc-600 text-white text-sm rounded font-medium transition-colors disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
              <div className="pt-3 mt-1 border-t border-zinc-800 space-y-2">
                <p className="text-xs text-zinc-500">Suspected illegal content? Do not press Reject. Quarantine bans the member, keeps every file, and blocks deletion.</p>
                <textarea value={holdNote} onChange={e => setHoldNote(e.target.value)} rows={2} placeholder="What you found and when (required, goes in the audit log)"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-white text-sm focus:outline-none focus:border-zinc-500 resize-none" />
                <button onClick={() => quarantine(false)} disabled={loading} className="px-4 py-2 bg-red-900 hover:bg-red-800 text-white text-sm rounded disabled:opacity-50">Quarantine (suspected illegal content)</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function AdminDashboard({ pending, recent, refMap, held }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<'pending' | 'recent'>('pending')

  async function signOut() {
    const supabase = createSupabaseBrowserClient()
    await supabase.auth.signOut()
    router.push('/admin/login')
    router.refresh()
  }

  const guitars = tab === 'pending' ? pending : recent

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Admin</h1>
          <p className="text-zinc-500 text-sm mt-1">Review and curate submissions</p>
        </div>
        <button onClick={signOut} className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">
          Sign out
        </button>
      </div>

      <div className="flex gap-1 mb-6 bg-zinc-900 p-1 rounded-lg w-fit">
        <button
          onClick={() => setTab('pending')}
          className={`px-4 py-2 rounded text-sm font-medium transition-colors ${tab === 'pending' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'}`}
        >
          Pending {pending.length > 0 && <span className="ml-1 bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">{pending.length}</span>}
        </button>
        <button
          onClick={() => setTab('recent')}
          className={`px-4 py-2 rounded text-sm font-medium transition-colors ${tab === 'recent' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'}`}
        >
          Recent decisions
        </button>
      </div>

      {guitars.length === 0 ? (
        <p className="text-zinc-600 text-sm py-8 text-center">
          {tab === 'pending' ? 'No pending submissions.' : 'No decisions yet.'}
        </p>
      ) : (
        <div className="space-y-3">
          {guitars.map(g => (
            <GuitarPanel
              key={g.id}
              guitar={g}
              refMap={refMap}
              held={held.includes(g.id)}
              onAction={() => router.refresh()}
            />
          ))}
        </div>
      )}
    </div>
  )
}
