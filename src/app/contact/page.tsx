import type { Metadata } from 'next'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import FormClosed from '@/components/FormClosed'
import PreviewBanner from '@/components/PreviewBanner'
import { IS_LOCAL_DEV } from '@/lib/config'
import { canPreviewLockedPages } from '@/lib/preview'
import AboutSubnav from '@/components/AboutSubnav'
import ContactForm from './ContactForm'

export const metadata: Metadata = {
  title: 'Contact — Maverick Guitars Registry',
  description: 'Get in touch with the Maverick Guitars Registry.',
}

export default async function ContactPage() {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('site_settings').select('contact_open').maybeSingle()
  // Fails closed: if the switch can't be read, the form is treated as closed
  const closed = !IS_LOCAL_DEV && !(data as { contact_open?: boolean } | null)?.contact_open
  const preview = closed ? await canPreviewLockedPages() : false

  if (closed && !preview) {
    return <FormClosed title="CONTACT FORM CLOSED" message="The contact form is temporarily unavailable. Please check back soon." />
  }

  const { data: { user } } = await supabase.auth.getUser()

  return (
    <>
      {preview && <PreviewBanner />}
      <AboutSubnav current="/contact" />
      <ContactForm signedIn={!!user} />
    </>
  )
}
