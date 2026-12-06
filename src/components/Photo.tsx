import type { CSSProperties } from 'react'

// The only way to draw a photo on the site (a lint rule bans raw <img>). Two variants, so the
// "reduced copy in tiles, full image on open" rule (see src/lib/image-rules.ts) cannot be forgotten:
//   <TilePhoto thumbUrl fullUrl>  a tile or list thumbnail. Draws thumbUrl if there is one, otherwise the full image.
//   <FullPhoto url>               a large view of one image (detail page, lightbox).
// Both load lazily (only when scrolled near) and send no referrer, which keeps the image host from blocking us.

// A photo still waiting for approval holds a private reference, not a web address. Never request it: draw a placeholder.
const PENDING = /^pending:/
function Placeholder({ alt, style }: { alt: string; style?: CSSProperties }) {
  return (
    <div role="img" aria-label={alt} style={{ width: '100%', height: '100%', minHeight: '48px', background: '#1e1e1e', color: '#3a3835',
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontFamily: 'var(--font-dm-mono)', ...style }}>
      Awaiting approval
    </div>
  )
}

type Common = { alt: string; style?: CSSProperties; priority?: boolean; onError?: () => void }

export function TilePhoto({ thumbUrl, fullUrl, alt, style, priority, onError }: Common & { thumbUrl?: string | null; fullUrl: string }) {
  if (PENDING.test(thumbUrl || fullUrl)) return <Placeholder alt={alt} style={style} />
  return (
    // eslint-disable-next-line no-restricted-syntax, @next/next/no-img-element
    <img
      src={thumbUrl || fullUrl}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={onError}
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...style }}
    />
  )
}

export function FullPhoto({ url, alt, style, priority, onError }: Common & { url: string }) {
  if (PENDING.test(url)) return <Placeholder alt={alt} style={{ aspectRatio: '1', ...style }} />
  return (
    // eslint-disable-next-line no-restricted-syntax, @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={onError}
      style={{ width: '100%', display: 'block', ...style }}
    />
  )
}
