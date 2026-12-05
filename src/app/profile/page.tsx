import { redirect } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import ProfileContent from '@/components/ProfileContent'

// Standard member profile. Super admins have their own profile at /admin (behind 2FA).
export default async function ProfilePage() {
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?next=/profile')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role === 'super_admin') redirect('/admin')

  return <ProfileContent />
}
