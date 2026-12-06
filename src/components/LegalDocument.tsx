import fs from 'fs'
import path from 'path'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { IS_LOCAL_DEV } from '@/lib/config'
import { canPreviewLockedPages } from '@/lib/preview'
import FormClosed from '@/components/FormClosed'
import PreviewBanner from '@/components/PreviewBanner'
import AboutSubnav from '@/components/AboutSubnav'

const mono = 'var(--font-dm-mono)'

/** Renders content/legal/<file>. Hidden from the public until the "Legal pages" switch is on; super admin can preview. */
export default async function LegalDocument({ file, current }: { file: string; current: string }) {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('site_settings').select('legal_open').maybeSingle()
  // Fails closed: if the switch can't be read, treat the page as not published
  const closed = !IS_LOCAL_DEV && !(data as { legal_open?: boolean } | null)?.legal_open
  const preview = closed ? await canPreviewLockedPages() : false

  if (closed && !preview) {
    return <FormClosed title="UNDER CONSTRUCTION" message="This page is still being written. Please check back soon." />
  }

  const markdown = fs.readFileSync(path.join(process.cwd(), 'content', 'legal', file), 'utf-8')

  return (
    <>
      {preview && <PreviewBanner />}
      <AboutSubnav current={current} />
      <article style={{ maxWidth: '760px', margin: '0 auto', padding: '56px 24px 96px', color: '#c9c6c0', fontSize: '15px', lineHeight: 1.75 }}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: '44px', letterSpacing: '2px', color: '#f0ede8', fontWeight: 400, marginBottom: '16px' }}>{children}</h1>,
            h2: ({ children }) => <h2 style={{ fontFamily: mono, fontSize: '13px', letterSpacing: '2px', textTransform: 'uppercase', color: '#c8a96e', fontWeight: 500, marginTop: '40px', marginBottom: '12px' }}>{children}</h2>,
            p: ({ children }) => <p style={{ marginBottom: '14px' }}>{children}</p>,
            ul: ({ children }) => <ul style={{ paddingLeft: '22px', marginBottom: '14px', listStyle: 'disc' }}>{children}</ul>,
            li: ({ children }) => <li style={{ marginBottom: '6px' }}>{children}</li>,
            strong: ({ children }) => <strong style={{ color: '#f0ede8', fontWeight: 500 }}>{children}</strong>,
            a: ({ href, children }) => <a href={href} style={{ color: '#c8a96e', textDecoration: 'underline', textUnderlineOffset: '3px' }}>{children}</a>,
            blockquote: ({ children }) => <blockquote style={{ borderLeft: '2px solid #c8a96e', background: 'rgba(200,169,110,0.06)', padding: '10px 16px', margin: '0 0 20px', color: '#9e9b96' }}>{children}</blockquote>,
            table: ({ children }) => <div style={{ overflowX: 'auto', marginBottom: '20px' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>{children}</table></div>,
            th: ({ children }) => <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid rgba(255,255,255,0.15)', color: '#f0ede8', fontWeight: 500, fontFamily: mono, fontSize: '11px', letterSpacing: '1px', textTransform: 'uppercase' }}>{children}</th>,
            td: ({ children }) => <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(255,255,255,0.06)', verticalAlign: 'top' }}>{children}</td>,
          }}
        >
          {markdown}
        </ReactMarkdown>
      </article>
    </>
  )
}
