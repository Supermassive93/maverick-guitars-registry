import type { Metadata } from 'next'
import { Bebas_Neue, DM_Sans, DM_Mono } from 'next/font/google'
import './globals.css'
import Nav from '@/components/Nav'
import EvidencePanelPositioner from '@/components/EvidencePanelPositioner'
import SupportFooterCta from '@/components/SupportFooterCta'
import LegalLinks from '@/components/LegalLinks'
import { getAboutItems } from '@/lib/about-nav'
import { Analytics } from '@vercel/analytics/next'

const bebasNeue = Bebas_Neue({ variable: '--font-bebas', weight: '400', subsets: ['latin'] })
const dmSans    = DM_Sans({ variable: '--font-dm-sans', subsets: ['latin'], weight: ['300','400','500'] })
const dmMono    = DM_Mono({ variable: '--font-dm-mono', subsets: ['latin'], weight: ['300','400','500'] })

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
  return (
    <html lang="en">
      <body className={`${bebasNeue.variable} ${dmSans.variable} ${dmMono.variable} antialiased min-h-screen`}>
        <Nav aboutItems={aboutItems} />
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
