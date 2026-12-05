import { Suspense } from 'react'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import FormClosed from '@/components/FormClosed'
import { IS_LOCAL_DEV } from '@/lib/config'
import fs from 'fs'
import path from 'path'
import SubmitForm from './SubmitForm'
import { canPreviewLockedPages } from '@/lib/preview'
import PreviewBanner from '@/components/PreviewBanner'

export default async function SubmitPage() {
  const supabase = await createSupabaseServerClient()
  const { data: settingsRaw } = await supabase.from('site_settings').select('submissions_open').maybeSingle()
  const data = settingsRaw as { submissions_open: boolean } | null

  const closed = !IS_LOCAL_DEV && !!data && !data.submissions_open
  const preview = closed ? await canPreviewLockedPages() : false
  if (closed && !preview) {
    return (
      <FormClosed
        title="SUBMISSIONS PAUSED"
        message="Guitar submissions are temporarily closed. Check back soon."
      />
    )
  }

  // Silhouette overlays are discovered from /public/silhouettes, so dropping a new file in is enough
  let silhouetteFiles: string[] = []
  try {
    silhouetteFiles = fs.readdirSync(path.join(process.cwd(), 'public', 'silhouettes')).filter(f => f.endsWith('.svg'))
  } catch {}

  return <>{preview && <PreviewBanner />}<Suspense><SubmitForm silhouetteFiles={silhouetteFiles} /></Suspense></>
}
