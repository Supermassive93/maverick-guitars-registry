import type { Metadata } from 'next'
import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import FormClosed from '@/components/FormClosed'
import PreviewBanner from '@/components/PreviewBanner'
import AboutSubnav from '@/components/AboutSubnav'
import { IS_LOCAL_DEV } from '@/lib/config'
import { canPreviewLockedPages } from '@/lib/preview'

export const metadata: Metadata = {
  title: 'About — Maverick Guitars Registry',
  description: 'An independent, community-supported project documenting Maverick guitars.',
}

const body: React.CSSProperties = { color: '#9e9b96', fontSize: '15px', lineHeight: 1.8, marginBottom: '16px' }
const heading: React.CSSProperties = { fontFamily: 'var(--font-bebas)', fontSize: '28px', letterSpacing: '2px', color: '#c8a96e', margin: '40px 0 14px' }
const link: React.CSSProperties = { color: '#c8a96e', textDecoration: 'underline', textUnderlineOffset: '3px' }

export default async function AboutPage() {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('site_settings').select('about_open').maybeSingle()
  // Fails closed: if the switch can't be read, the page is treated as not published
  const closed = !IS_LOCAL_DEV && !(data as { about_open?: boolean } | null)?.about_open
  const preview = closed ? await canPreviewLockedPages() : false

  if (closed && !preview) {
    return <FormClosed title="UNDER CONSTRUCTION" message="This page is still being written. Please check back soon." />
  }

  return (
    <>
      {preview && <PreviewBanner />}
      <AboutSubnav current="/about" />
      <article style={{ maxWidth: '760px', margin: '0 auto', padding: '40px 24px 96px' }}>
        <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: '52px', letterSpacing: '2px', color: '#f0ede8', fontWeight: 400, marginBottom: '8px' }}>
          ABOUT THE REGISTRY
        </h1>
        <p style={{ ...body, fontSize: '17px', color: '#c9c6c0' }}>
          The Maverick Guitars Registry is an independent, community-supported project that documents Maverick guitars:
          the instruments, the models, the people and the paper trail behind them.
        </p>

        <h2 style={heading}>WHAT YOU&apos;LL FIND HERE</h2>
        <p style={body}>
          <strong style={{ color: '#f0ede8', fontWeight: 500 }}>The Registry</strong> is a growing record of individual guitars, built from owners&apos;
          submissions and checked against the evidence. The <Link href="/models" style={link}>Model Guide</Link> sets out the range, its
          generations and how to tell them apart. The <Link href="/archive" style={link}>Archive</Link> holds the catalogues, press and other
          primary sources we rely on, along with the company&apos;s history.
        </p>

        <h2 style={heading}>HOW IT WORKS</h2>
        <p style={body}>
          We try to show our working. Where the Registry states something about a model or a guitar, it should be traceable to a source, and
          where something is our own reasoned conclusion rather than documented fact, we say so. Our{' '}
          <Link href="/archive#methodology" style={link}>methodology</Link> and{' '}
          <Link href="/archive#inferences" style={link}>recorded inferences</Link> explain how evidence is weighed.
        </p>
        <p style={body}>
          Information on the site is offered as guidance. It can be incomplete, and we can&apos;t guarantee that any particular guitar is genuine
          or correctly described.
        </p>

        <h2 style={heading}>INDEPENDENT AND COMMUNITY-RUN</h2>
        <p style={body}>
          This is a passion project, run by enthusiasts and supported by the community, hence the .org. It is{' '}
          <strong style={{ color: '#f0ede8', fontWeight: 500 }}>not affiliated with or endorsed by the original Maverick Guitar Company</strong>.
          Brand names and logos belong to their owners and appear here only to identify the instruments being documented.
        </p>

        <h2 style={heading}>TAKE PART</h2>
        <p style={body}>
          If you own a Maverick, you can add it to the Registry. If you have catalogues, magazine pages, photographs or stories, we&apos;d love
          to hear about them. And if you&apos;d like to help keep the site running, you can{' '}
          <Link href="/support" style={link}>support the project</Link>.
        </p>

        <h2 style={heading}>YOUR DATA</h2>
        <p style={body}>
          We collect as little personal information as we can. Members use a username rather than a real name, and guitar locations are kept to a
          city or region. The details are in our Privacy Notice, and the rules for using the site are in the Terms of Use.
        </p>
      </article>
    </>
  )
}
