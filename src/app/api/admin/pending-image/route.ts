import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { requireAdmin, SAFE_PENDING_PATH } from '@/lib/guitar-images'
import { isPendingRef, pendingPath, pendingThumbPath } from '@/lib/pending-images'

// Lets the super admin (2FA session) view a pending photo during review. ?ref=pending:<path>[&thumb=1]
export async function GET(request: NextRequest) {
  const supabase = (await createSupabaseServerClient()) as unknown as SupabaseClient
  if (!(await requireAdmin(supabase))) return new NextResponse('Forbidden', { status: 403 })
  const ref = request.nextUrl.searchParams.get('ref')
  if (!isPendingRef(ref) || !SAFE_PENDING_PATH.test(pendingPath(ref))) return new NextResponse('Bad request', { status: 400 })
  const path = request.nextUrl.searchParams.get('thumb') ? pendingThumbPath(pendingPath(ref)) : pendingPath(ref)
  const { data, error } = await supabase.storage.from('pending-images').download(path)
  if (error || !data) return new NextResponse('Not found', { status: 404 })
  return new NextResponse(await data.arrayBuffer(), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' } })
}
