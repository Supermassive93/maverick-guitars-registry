import Link from 'next/link'
import { getAboutItems } from '@/lib/about-nav'

/** Tab bar shown at the top of the About, Help, Contact, Privacy and Terms pages so they can be navigated as one section. */
export default async function AboutSubnav({ current }: { current: string }) {
  const items = await getAboutItems()
  if (items.length < 2) return null
  return (
    <nav aria-label="About section" style={{
      display: 'flex', gap: '4px', justifyContent: 'center', flexWrap: 'wrap',
      padding: '20px 16px 0', fontFamily: 'var(--font-dm-mono)', fontSize: '11px', letterSpacing: '1px', textTransform: 'uppercase',
    }}>
      {items.map(item => {
        const active = item.href === current
        return (
          <Link key={item.href} href={item.href} style={{
            padding: '8px 14px', textDecoration: 'none',
            color: active ? '#c8a96e' : '#9e9b96',
            borderBottom: `2px solid ${active ? '#c8a96e' : 'rgba(255,255,255,0.08)'}`,
          }}>
            {item.label}{item.badge ? <span style={{ marginLeft: '6px', color: '#5c5a57' }}>· {item.badge}</span> : null}
          </Link>
        )
      })}
    </nav>
  )
}
