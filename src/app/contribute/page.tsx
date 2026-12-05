import { createSupabaseServerClient } from '@/lib/supabase-server'
import FormClosed from '@/components/FormClosed'
import { IS_LOCAL_DEV } from '@/lib/config'
import ContributeForm from './ContributeForm'
import { canPreviewLockedPages } from '@/lib/preview'
import PreviewBanner from '@/components/PreviewBanner'

export default async function ContributePage() {
  const supabase = await createSupabaseServerClient()
  const { data: settingsRaw } = await supabase.from('site_settings').select('contributions_open').maybeSingle()
  const data = settingsRaw as { contributions_open: boolean } | null

  const closed = !IS_LOCAL_DEV && !!data && !data.contributions_open
  const preview = closed ? await canPreviewLockedPages() : false
  if (closed && !preview) {
    return (
      <FormClosed
        title="CONTRIBUTIONS PAUSED"
        message="The contributions form is temporarily closed. Check back soon."
      />
    )
  }

  return <>{preview && <PreviewBanner />}<ContributeForm /></>
}
