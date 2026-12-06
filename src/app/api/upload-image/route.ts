import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import crypto from 'node:crypto'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import { IS_LOCAL_DEV } from '@/lib/config'
import { THUMB_WIDTH, THUMB_QUALITY } from '@/lib/image-rules'
import { PENDING_PREFIX, pendingThumbPath, MAX_PENDING_FILES } from '@/lib/pending-images'

// Photos reach us ONLY as part of a submission: a signed-in member, submissions open, account allowed to upload.
// The photo is re-encoded here (so hidden data such as GPS is removed and the file is known to be a real JPEG),
// then stored in a PRIVATE bucket. It becomes public only when an admin approves the guitar. The response is a
// private reference, never a web address. The upload itself runs as the member, so the database rules
// (own folder only, account may upload, submissions open) apply on top of the checks below.
const MAX_BYTES = 4 * 1024 * 1024          // as received (the form sends well under 1 MB)
const MAX_EDGE = 1800                      // kept sharp enough for a detail view; never upscaled
const ALLOWED_ORIGIN = 'https://www.maverickguitars.org'

function looksLikeJpeg(b: Uint8Array) {
  return b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
}
function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (origin && origin !== ALLOWED_ORIGIN && !(IS_LOCAL_DEV && origin.startsWith('http://localhost'))) {
    return fail('Forbidden', 403)
  }

  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > MAX_BYTES + 50_000) return fail('Image is too large.', 413)

  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Please sign in to upload photos.', 401)

  // Per member and per IP (a full submission is at most 8 photos)
  if (!rateLimit(`upload:u:${user.id}`, 16, 10 * 60_000) || !rateLimit(`upload:ip:${clientIp(request)}`, 32, 10 * 60_000)) {
    return fail('Too many uploads. Please wait a few minutes and try again.', 429)
  }

  // Fail closed: submissions must be open and this account must be allowed to upload (also enforced by the database)
  const { data: settings } = await supabase.from('site_settings').select('submissions_open').maybeSingle()
  if ((settings as { submissions_open: boolean } | null)?.submissions_open !== true && !IS_LOCAL_DEV) {
    return fail('Submissions are currently closed.', 403)
  }
  const { data: allowed } = await (supabase as unknown as SupabaseClient).rpc('account_allows', { fn: 'upload' })
  if (allowed !== true) return fail('Your account is not currently able to upload photos.', 403)

  // Cap on photos waiting for review (they are removed when the guitar is approved or rejected)
  const { data: waiting } = await supabase.storage.from('pending-images').list(user.id, { limit: MAX_PENDING_FILES + 1 })
  if ((waiting?.length ?? 0) >= MAX_PENDING_FILES) return fail('You have too many photos waiting for review.', 429)

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('image')
  if (!(file instanceof File)) return fail('No image provided', 400)
  if (file.size === 0 || file.size > MAX_BYTES) return fail('Image is too large.', 413)

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!looksLikeJpeg(bytes)) return fail('Only JPEG photos are accepted.', 415)

  let full: Buffer, thumb: Buffer
  try {
    const src = sharp(bytes, { limitInputPixels: 50_000_000 })
    const meta = await src.metadata()
    if (meta.format !== 'jpeg') return fail('Only JPEG photos are accepted.', 415)
    // rotate() applies the camera's orientation; metadata (EXIF, GPS) is dropped because we never ask to keep it
    full = await src.clone().rotate().resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true }).toBuffer()
    thumb = await sharp(full).resize({ width: THUMB_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: THUMB_QUALITY, mozjpeg: true }).toBuffer()
  } catch {
    return fail('That file could not be read as a photo.', 415)
  }

  const path = `${user.id}/${crypto.randomUUID()}.jpg`
  const bucket = supabase.storage.from('pending-images')
  const a = await bucket.upload(path, full, { contentType: 'image/jpeg', upsert: false })
  if (a.error) return fail('Upload failed', 502)
  const b = await bucket.upload(pendingThumbPath(path), thumb, { contentType: 'image/jpeg', upsert: false })
  if (b.error) { await bucket.remove([path]); return fail('Upload failed', 502) }

  return NextResponse.json({ ref: `${PENDING_PREFIX}${path}` })
}
