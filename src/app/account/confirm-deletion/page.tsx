import { redirect } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import ConfirmDeletionButton from '@/components/ConfirmDeletionButton'

// Landing page for the emailed confirmation link. Requires sign-in. Deliberately does nothing on load:
// the member must press the button (so email scanners that open links can't trigger it).
export default async function ConfirmDeletionPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  const t = typeof token === 'string' ? token : ''
  if (!user) redirect(`/login?next=${encodeURIComponent(`/account/confirm-deletion?token=${t}`)}`)

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
      <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: '40px', letterSpacing: '1px', color: '#f0ede8', marginBottom: '12px' }}>Confirm account deletion</h1>
      <ConfirmDeletionButton token={t} />
    </div>
  )
}
