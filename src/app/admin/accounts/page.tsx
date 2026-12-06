import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import AccountControls from '@/components/AccountControls'

// Admin-only account moderation (suspend, ban, per-function locks). Requires super_admin AND a 2FA session;
// the database functions it calls re-check both, so this page is a convenience, not the security boundary.
export default async function AdminAccountsPage() {
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'super_admin') redirect('/')

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel !== 'aal2') redirect('/admin/mfa')

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '48px 24px' }}>
      <Link href="/admin" style={{ fontFamily: 'var(--font-dm-mono)', fontSize: '11px', color: '#5c5a57', textDecoration: 'none' }}>
        ← Admin
      </Link>
      <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: '40px', letterSpacing: '1px', color: '#f0ede8', margin: '12px 0 4px' }}>
        Account controls
      </h1>
      <p style={{ fontFamily: 'var(--font-dm-mono)', fontSize: '11px', color: '#5c5a57', marginBottom: '28px' }}>
        Suspend, ban or restrict members. Every action needs a reason and a note and is recorded in the audit log.
      </p>
      <AccountControls />
    </div>
  )
}
