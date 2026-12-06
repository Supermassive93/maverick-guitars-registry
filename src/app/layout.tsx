import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import Nav from '@/components/Nav'
import EvidencePanelPositioner from '@/components/EvidencePanelPositioner'
import SupportFooterCta from '@/components/SupportFooterCta'
import LegalLinks from '@/components/LegalLinks'
import { getAboutItems } from '@/lib/about-nav'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { Analytics } from '@vercel/analytics/next'

// Fonts are self-hosted (src/fonts, SIL Open Font License) so a build never has to download them from Google
const bebasNeue = localFont({
  variable: '--font-bebas',
  display: 'swap',
  src: [{ path: '../fonts/bebas-neue-latin-400-normal.woff2', weight: '400', style: 'normal' }],
})
const dmSans = localFont({
  variable: '--font-dm-sans',
  display: 'swap',
  src: [
    { path: '../fonts/dm-sans-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../fonts/dm-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/dm-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
})
const dmMono = localFont({
  variable: '--font-dm-mono',
  display: 'swap',
  src: [
    { path: '../fonts/dm-mono-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../fonts/dm-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/dm-mono-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
})

export const metadata: Metadata = {
  metadataBase: new URL('https://www.maverickguitars.org'),
  title: 'Maverick Guitars Registry',
  description: 'The community registry, identification guide and archive for Maverick Guitars — the British guitar brand active 1998–2006.',
  alternates: {
    canonical: 'https://www.maverickguitars.org',
  },
  openGraph: {
    title: 'Maverick Guitars Registry',
    description: 'The community registry, identification guide and archive for Maverick Guitars.',
    url: 'https://www.maverickguitars.org',
    siteName: 'Maverick Guitars Registry',
    type: 'website',
  },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const aboutItems = await getAboutItems()
  // Fails closed: if the switch can't be read, Submit shows as "Soon"
  const supabase = await createSupabaseServerClient()
  const { data: flagRow } = await supabase.from('site_settings').select('submissions_open').maybeSingle()
  const submissionsOpen = !!(flagRow as { submissions_open?: boolean } | null)?.submissions_open
  return (
    <html lang="en">
      <body className={`${bebasNeue.variable} ${dmSans.variable} ${dmMono.variable} antialiased min-h-screen`}>
        <Nav aboutItems={aboutItems} submissionsOpen={submissionsOpen} />
        <EvidencePanelPositioner />
        <main style={{ paddingTop: '56px' }}>{children}</main>
        <footer style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }} className="mt-24 py-10 text-center text-sm">
          <SupportFooterCta />
          <LegalLinks />
          <p style={{ color: '#5c5a57', fontFamily: 'var(--font-dm-mono)' }}>
            Maverick Guitars Registry — an independent, community-supported project
          </p>
          <p style={{ color: '#5c5a57', fontFamily: 'var(--font-dm-mono)', marginTop: '4px' }}>
            Not affiliated with or endorsed by the original Maverick Guitar Company
          </p>
        </footer>
        <Analytics />
      </body>
    </html>
  )
}
