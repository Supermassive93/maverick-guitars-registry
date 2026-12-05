import { createSupabaseServerClient } from '@/lib/supabase-server'

/**
 * True only for the super admin on a 2FA session. Lets the admin see pages that are switched off
 * for the public as if they were live (the page shows a preview banner). Visual only: the database
 * rules and the switches remain the real lock for everyone else.
 */
export async function canPreviewLockedPages(): Promise<boolean> {
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'super_admin') return false
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return aal?.currentLevel === 'aal2'
}
