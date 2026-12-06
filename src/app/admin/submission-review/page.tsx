import { redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { getRefValues } from '@/lib/ref-values'
import type { Guitar } from '@/lib/types'
import { GUITAR_PUBLIC_COLUMNS } from '@/lib/guitar-columns'
import AdminDashboard from './AdminDashboard'

export default async function AdminPage() {
  const supabase = await createSupabaseServerClient()
  // The generated DB types lag behind the schema (e.g. guitars.neck_mount), so guitar queries use an untyped client
  const db = supabase as unknown as SupabaseClient

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'super_admin') redirect('/')

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel !== 'aal2') redirect('/admin/mfa')

  const [{ data: pending }, { data: recent }, refMap, { data: holds }] = await Promise.all([
    db
      .from('guitars')
      .select(`${GUITAR_PUBLIC_COLUMNS}, model_specifications(model)`)
      .eq('status', 'Pending')
      .order('date_submitted', { ascending: true }),
    db
      .from('guitars')
      .select(`${GUITAR_PUBLIC_COLUMNS}, model_specifications(model)`)
      .in('status', ['Approved', 'Rejected'])
      .order('last_updated', { ascending: false })
      .limit(20),
    getRefValues(),
    db.rpc('admin_list_holds'),
  ])

  // Private fields (admin notes) come through an admin-only function, never the public columns
  const rows = [...(pending ?? []), ...(recent ?? [])] as unknown as Guitar[]
  const { data: priv } = rows.length
    ? await db.rpc('admin_guitar_private', { guitar_ids: rows.map(g => g.id) })
    : { data: [] }
  const notes = new Map(((priv ?? []) as { id: string; admin_notes: string | null }[]).map(p => [p.id, p.admin_notes]))
  const withNotes = (g: Guitar): Guitar => ({ ...g, admin_notes: notes.get(g.id) ?? null })

  return (
    <AdminDashboard
      pending={((pending ?? []) as unknown as Guitar[]).map(withNotes)}
      recent={((recent ?? []) as unknown as Guitar[]).map(withNotes)}
      refMap={refMap}
      held={((holds ?? []) as { guitar_id: string | null }[]).flatMap(h => (h.guitar_id ? [h.guitar_id] : []))}
    />
  )
}
