import { createSupabaseServerClient } from '@/lib/supabase-server'
import { canPreviewLockedPages } from '@/lib/preview'
import { IS_LOCAL_DEV } from '@/lib/config'

export type AboutItem = { href: string; label: string; description: string; badge?: string }

const DEFS = [
  { flag: 'about_open', href: '/about', label: 'About', description: 'What the Registry is and how it works' },
  { flag: 'help_open', href: '/help', label: 'Help', description: 'Deleting your account, appeals and reporting a member' },
  { flag: 'contact_open', href: '/contact', label: 'Contact Us', description: 'Get in touch through the contact form' },
  { flag: 'legal_open', href: '/privacy', label: 'Privacy Notice', description: 'What data we hold, and why' },
  { flag: 'legal_open', href: '/terms', label: 'Terms of Use', description: 'The rules for using the site and contributing' },
] as const

/**
 * The pages in the About section, shown in the menu to everyone so the section is always visible.
 * A page whose switch is off is marked "Soon" and opens an "under construction" notice for the public.
 * The super admin (2FA session) sees those pages marked "Preview" and can open them in full.
 */
export async function getAboutItems(): Promise<AboutItem[]> {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('site_settings').select('about_open, help_open, contact_open, legal_open').maybeSingle()
  const flags = (data ?? {}) as Record<string, boolean | undefined>
  const anyOff = DEFS.some(d => !flags[d.flag])
  const preview = anyOff ? (IS_LOCAL_DEV || await canPreviewLockedPages()) : false
  return DEFS.map(d => ({
    href: d.href, label: d.label, description: d.description,
    ...(flags[d.flag] ? {} : { badge: preview ? 'Preview' : 'Soon' }),
  }))
}
