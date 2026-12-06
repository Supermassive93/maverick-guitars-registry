import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import { IS_LOCAL_DEV } from '@/lib/config'

// The submit form crops every photo to a JPEG of at most 900x1200 (well under 1 MB in practice).
// Guests may submit, so this stays open to anonymous users, but only accepts what the form produces.
const MAX_BYTES = 2 * 1024 * 1024
const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'

function looksLikeJpeg(b: Uint8Array) {
  return b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

export async function POST(request: NextRequest) {
  // Only our own pages may call this from a browser
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) {
    return fail('Forbidden', 403)
  }

  // A full submission is at most 8 photos; allow two attempts' worth per 10 minutes per IP
  if (!rateLimit(`upload:${clientIp(request)}`, 16, 10 * 60_000)) {
    return fail('Too many uploads. Please wait a few minutes and try again.', 429)
  }

  // Reject oversized bodies before reading them
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > MAX_BYTES + 50_000) return fail('Image is too large.', 413)

  // Uploads are only for open submissions (mirrors the /submit page's own check)
  if (!IS_LOCAL_DEV) {
    const supabase = await createSupabaseServerClient()
    const { data: settings } = await supabase.from('site_settings').select('submissions_open').maybeSingle()
    // Fail closed: if the switch can't be read, or is off, refuse
    if ((settings as { submissions_open: boolean } | null)?.submissions_open !== true) {
      return fail('Submissions are currently closed.', 403)
    }

    // A signed-in member whose account is suspended, banned or locked from uploads may not upload
    // (enforced here and in the database function; guests are handled by the switch above)
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: allowed } = await (supabase as unknown as SupabaseClient).rpc('account_allows', { fn: 'upload' })
      if (allowed !== true) return fail('Your account is not currently able to upload photos.', 403)
    }
  }

  const apiKey = process.env.IMGBB_API_KEY
  if (!apiKey) return fail('Image upload not configured', 500)

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('image')
  if (!(file instanceof File)) return fail('No image provided', 400)
  if (file.size === 0 || file.size > MAX_BYTES) return fail('Image is too large.', 413)

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!looksLikeJpeg(bytes)) return fail('Only JPEG photos are accepted.', 415)

  const imgbbForm = new FormData()
  imgbbForm.append('key', apiKey)
  imgbbForm.append('image', new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg')

  try {
    const response = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      body: imgbbForm,
      signal: AbortSignal.timeout(20_000),
    })
    const data = await response.json()
    if (!data.success) return fail('Upload failed', 502)
    return NextResponse.json({
      url: data.data.url,
      display_url: data.data.display_url,
      thumb: data.data.thumb?.url,
    })
  } catch {
    return fail('Upload failed', 502)
  }
}
