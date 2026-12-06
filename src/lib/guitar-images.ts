// Server-only helpers for moving a guitar's photos between the private "pending-images" bucket and the public "site-images" bucket.
// Always called with the admin's own session (2FA), so the database rules are the lock; no service key is involved.
import type { SupabaseClient } from '@supabase/supabase-js'
import { isPendingRef, pendingPath, pendingThumbPath, PUBLIC_BUCKET } from '@/lib/pending-images'

export const SAFE_PENDING_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/

export async function requireAdmin(supabase: SupabaseClient) {
  const { data } = await supabase.rpc('is_super_admin')
  return data === true
}

/** True if a legal hold is on this guitar (admin session only). Photos under a hold must not be published or deleted. */
export async function isGuitarHeld(supabase: SupabaseClient, guitarId: string) {
  const { data } = await supabase.rpc('admin_list_holds')
  return ((data ?? []) as { guitar_id: string | null }[]).some(h => h.guitar_id === guitarId)
}

type GuitarImageRows = {
  image_urls: string[] | null
  primary_image_url: string | null
  photos: { id: string; url: string }[]
}

export async function loadGuitarImages(supabase: SupabaseClient, guitarId: string): Promise<GuitarImageRows | null> {
  const { data: g } = await supabase.from('guitars').select('image_urls, primary_image_url').eq('id', guitarId).maybeSingle()
  if (!g) return null
  const { data: photos } = await supabase.from('guitar_photos').select('id, url').eq('guitar_id', guitarId)
  return { image_urls: g.image_urls ?? null, primary_image_url: g.primary_image_url ?? null, photos: photos ?? [] }
}

export function pendingRefsOf(rows: GuitarImageRows): string[] {
  const all = [...(rows.image_urls ?? []), rows.primary_image_url, ...rows.photos.map(p => p.url)]
  return [...new Set(all.filter(isPendingRef))]
}

/** Copy every pending photo (and its thumbnail) of a guitar into the public bucket, then point the guitar at the copies. */
export async function publishGuitarImages(supabase: SupabaseClient, guitarId: string): Promise<{ error?: string; published: number }> {
  const rows = await loadGuitarImages(supabase, guitarId)
  if (!rows) return { error: 'Guitar not found.', published: 0 }
  const refs = pendingRefsOf(rows)
  if (refs.length === 0) return { published: 0 }

  const map = new Map<string, { url: string; thumb: string }>()
  const copied: string[] = []
  const toDelete: string[] = []
  const publicBase = supabase.storage.from(PUBLIC_BUCKET)
  try {
    for (const ref of refs) {
      const path = pendingPath(ref)
      if (!SAFE_PENDING_PATH.test(path)) throw new Error('Unexpected photo reference.')
      const name = path.split('/')[1]
      const target = `guitars/${guitarId}/${name}`
      const targetThumb = `guitars/${guitarId}/${name.replace(/\.jpg$/, '_t.jpg')}`
      for (const [from, to] of [[path, target], [pendingThumbPath(path), targetThumb]] as const) {
        const dl = await supabase.storage.from('pending-images').download(from)
        if (dl.error || !dl.data) throw new Error('Could not read a pending photo.')
        const up = await publicBase.upload(to, dl.data, { contentType: 'image/jpeg', upsert: true })
        if (up.error) throw new Error('Could not publish a photo.')
        copied.push(to); toDelete.push(from)
      }
      map.set(ref, { url: publicBase.getPublicUrl(target).data.publicUrl, thumb: publicBase.getPublicUrl(targetThumb).data.publicUrl })
    }

    const swap = (v: string | null) => (v && map.get(v)?.url) || v
    const primary = rows.primary_image_url
    const { error: gErr } = await supabase.from('guitars').update({
      image_urls: rows.image_urls ? rows.image_urls.map(u => swap(u) as string) : null,
      primary_image_url: swap(primary),
      primary_thumb_url: primary && map.get(primary)?.thumb ? map.get(primary)!.thumb : null,
    }).eq('id', guitarId)
    if (gErr) throw new Error('Could not update the guitar.')
    for (const p of rows.photos) {
      const m = map.get(p.url)
      if (!m) continue
      const { error } = await supabase.from('guitar_photos').update({ url: m.url, thumb_url: m.thumb }).eq('id', p.id)
      if (error) throw new Error('Could not update a photo record.')
    }
  } catch (e) {
    if (copied.length) await publicBase.remove(copied)   // nothing half-published
    return { error: e instanceof Error ? e.message : 'Publishing photos failed.', published: 0 }
  }
  await supabase.storage.from('pending-images').remove(toDelete)
  return { published: refs.length }
}

/** Delete a guitar's pending photos (rejected submission) and clear the references. */
export async function discardGuitarImages(supabase: SupabaseClient, guitarId: string): Promise<{ error?: string; removed: number }> {
  const rows = await loadGuitarImages(supabase, guitarId)
  if (!rows) return { error: 'Guitar not found.', removed: 0 }
  const refs = pendingRefsOf(rows)
  const files = refs.flatMap(r => { const p = pendingPath(r); return SAFE_PENDING_PATH.test(p) ? [p, pendingThumbPath(p)] : [] })
  if (files.length) await supabase.storage.from('pending-images').remove(files)
  const isPending = (v: string | null) => isPendingRef(v)
  await supabase.from('guitars').update({
    image_urls: rows.image_urls?.filter(u => !isPending(u)) ?? null,
    primary_image_url: isPending(rows.primary_image_url) ? null : rows.primary_image_url,
  }).eq('id', guitarId)
  const ids = rows.photos.filter(p => isPending(p.url)).map(p => p.id)
  if (ids.length) await supabase.from('guitar_photos').delete().in('id', ids)
  return { removed: refs.length }
}
