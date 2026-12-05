import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase-server'

// Footer links to the legal pages, shown only once the "Legal pages" switch is on
export default async function LegalLinks() {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('site_settings').select('legal_open').maybeSingle()
  if (!(data as { legal_open?: boolean } | null)?.legal_open) return null
  const style = { color: '#5c5a57', fontFamily: 'var(--font-dm-mono)', textDecoration: 'underline', textUnderlineOffset: '3px' } as const
  return (
    <p style={{ marginBottom: '6px' }}>
      <Link href="/privacy" style={style}>Privacy Notice</Link>
      <span style={{ color: '#5c5a57' }}> · </span>
      <Link href="/terms" style={style}>Terms of Use</Link>
    </p>
  )
}
