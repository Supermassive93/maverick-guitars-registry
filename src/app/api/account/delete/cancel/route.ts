import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { IS_LOCAL_DEV } from '@/lib/config'

const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// A member cancels their own pending deletion (admin-initiated ones are refused by the database function).
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) return fail('Forbidden', 403)
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Please sign in first.', 401)
  const { error } = await (supabase as unknown as SupabaseClient).rpc('cancel_account_deletion')
  if (error) return fail(error.message, 400)
  return NextResponse.json({ ok: true })
}
