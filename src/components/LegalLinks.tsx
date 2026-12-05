import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase-server'

// Footer links: Contact and the legal pages, each shown only once its admin switch is on
export default async function LegalLinks() {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('site_settings').select('legal_open, contact_open').maybeSingle()
  const flags = data as { legal_open?: boolean; contact_open?: boolean } | null
  const links: { href: string; label: string }[] = []
  if (flags?.contact_open) links.push({ href: '/contact', label: 'Contact' })
  if (flags?.legal_open) links.push({ href: '/privacy', label: 'Privacy Notice' }, { href: '/terms', label: 'Terms of Use' })
  if (links.length === 0) return null
  const style = { color: '#5c5a57', fontFamily: 'var(--font-dm-mono)', textDecoration: 'underline', textUnderlineOffset: '3px' } as const
  return (
    <p style={{ marginBottom: '6px' }}>
      {links.map((l, i) => (
        <span key={l.href}>
          {i > 0 && <span style={{ color: '#5c5a57' }}> · </span>}
          <Link href={l.href} style={style}>{l.label}</Link>
        </span>
      ))}
    </p>
  )
}
