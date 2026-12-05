import { createSupabaseServerClient } from '@/lib/supabase-server'
import FormClosed from '@/components/FormClosed'
import { IS_LOCAL_DEV } from '@/lib/config'
import RegisterForm from './RegisterForm'
import { canPreviewLockedPages } from '@/lib/preview'
import PreviewBanner from '@/components/PreviewBanner'

export default async function RegisterPage() {
  const supabase = await createSupabaseServerClient()
  const { data: settingsRaw } = await supabase.from('site_settings').select('registration_open').maybeSingle()
  const data = settingsRaw as { registration_open: boolean } | null

  const closed = !IS_LOCAL_DEV && !!data && !data.registration_open
  const preview = closed ? await canPreviewLockedPages() : false
  if (closed && !preview) {
    return (
      <FormClosed
        title="REGISTRATION PAUSED"
        message="New account registration is temporarily closed. Check back soon."
      />
    )
  }

  return <>{preview && <PreviewBanner />}<RegisterForm /></>
}
