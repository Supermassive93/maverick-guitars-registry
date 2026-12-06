import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { requireAdmin, isGuitarHeld, discardGuitarImages } from '@/lib/guitar-images'

// Called by the review screen when a submission is rejected: deletes its private photos.
export async function POST(request: NextRequest) {
  const supabase = (await createSupabaseServerClient()) as unknown as SupabaseClient
  if (!(await requireAdmin(supabase))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { guitarId } = await request.json().catch(() => ({}))
  if (typeof guitarId !== 'string' || !/^[0-9a-f-]{36}$/.test(guitarId)) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (await isGuitarHeld(supabase, guitarId)) return NextResponse.json({ error: 'This submission is under a legal hold. Release the hold first.' }, { status: 409 })
  const result = await discardGuitarImages(supabase, guitarId)
  if (result.error) return NextResponse.json({ error: result.error }, { status: 500 })
  return NextResponse.json({ ok: true, removed: result.removed })
}
