import type { Metadata } from 'next'
import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import FormClosed from '@/components/FormClosed'
import PreviewBanner from '@/components/PreviewBanner'
import AboutSubnav from '@/components/AboutSubnav'
import { IS_LOCAL_DEV } from '@/lib/config'
import { canPreviewLockedPages } from '@/lib/preview'

export const metadata: Metadata = {
  title: 'Help — Maverick Guitars Registry',
  description: 'How account procedures work: deleting your account, suspensions, appeals and reporting a member.',
}

const body: React.CSSProperties = { color: '#9e9b96', fontSize: '15px', lineHeight: 1.8, marginBottom: '16px' }
const heading: React.CSSProperties = { fontFamily: 'var(--font-bebas)', fontSize: '28px', letterSpacing: '2px', color: '#c8a96e', margin: '40px 0 14px' }
const link: React.CSSProperties = { color: '#c8a96e', textDecoration: 'underline', textUnderlineOffset: '3px' }
const strong: React.CSSProperties = { color: '#f0ede8', fontWeight: 500 }
const list: React.CSSProperties = { ...body, paddingLeft: '22px' }

export default async function HelpPage() {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('site_settings').select('help_open, contact_open').maybeSingle()
  const flags = (data ?? {}) as { help_open?: boolean; contact_open?: boolean }
  // Fails closed: if the switch can't be read, the page is treated as not published
  const closed = !IS_LOCAL_DEV && !flags.help_open
  const preview = closed ? await canPreviewLockedPages() : false

  if (closed && !preview) {
    return <FormClosed title="UNDER CONSTRUCTION" message="This page is still being written. Please check back soon." />
  }

  const contact = <Link href="/contact" style={link}>contact form</Link>

  return (
    <>
      {preview && <PreviewBanner />}
      <AboutSubnav current="/help" />
      <article style={{ maxWidth: '760px', margin: '0 auto', padding: '40px 24px 96px' }}>
        <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: '52px', letterSpacing: '2px', color: '#f0ede8', fontWeight: 400, marginBottom: '8px' }}>
          HELP
        </h1>
        <p style={{ ...body, fontSize: '17px', color: '#c9c6c0' }}>
          How the procedures around your account work: deleting it, what a suspension or ban means, how to appeal, and how to report a member.
        </p>

        <h2 style={heading}>DELETING YOUR ACCOUNT</h2>
        <p style={body}>You can delete your own account at any time from your profile page.</p>
        <ol style={list}>
          <li>Sign in and open your <Link href="/profile" style={link}>profile</Link>. At the bottom is a <span style={strong}>Delete account</span> section.</li>
          <li>Press <span style={strong}>Delete my account</span>. You can choose a reason from a list, or leave it as &ldquo;Prefer not to say&rdquo;. If you use an authenticator app, you will also be asked for a current code.</li>
          <li>We email you a confirmation link. It works once and expires after 24 hours. Open it while signed in and press the confirmation button. <span style={strong}>Nothing is deleted until you do this.</span></li>
          <li>Your account then enters a <span style={strong}>7-day grace period</span>. During this time you can still sign in, and you can press <span style={strong}>Cancel deletion</span> on your profile to stop it.</li>
          <li>When the 7 days are up, your account is erased automatically. We do not send a further email.</li>
        </ol>
        <p style={body}>If the confirmation link has expired, start again from your profile and we will send a new one.</p>

        <h2 style={heading}>WHAT HAPPENS WHEN YOUR ACCOUNT IS DELETED</h2>
        <ul style={list}>
          <li>Your sign-in details and your profile are permanently erased, and we no longer hold your email address.</li>
          <li>
            Guitars and other material you contributed stay in the Registry, because they were given to the project under the contribution
            licence. They are no longer linked to you and show as &ldquo;Anonymous (account erased)&rdquo;.
          </li>
          <li>
            Your username cannot be used again by anyone. We keep only a scrambled, one-way code of it for that purpose, so that nobody can
            take over a name that used to be yours.
          </li>
          <li>
            If you gave a reason, it is added to an anonymous tally. It is never linked to you or kept with your account.
          </li>
          <li>Administrator notes about your account are blanked. We keep only the type of action and its date.</li>
        </ul>
        <p style={body}>Deletion cannot be undone once the 7 days have passed. The Privacy Notice has the full detail.</p>

        <h2 style={heading}>SUSPENSIONS AND BANS</h2>
        <p style={body}>Administrators can restrict an account if the site rules are broken. There are three levels.</p>
        <ul style={list}>
          <li><span style={strong}>Restricted.</span> Some functions (submitting a guitar, contributing material, uploading images) are switched off for your account. You can still sign in and use the rest of the site.</li>
          <li><span style={strong}>Suspended.</span> You can sign in and look around, but you cannot submit, contribute or upload. A suspended member can still delete their own account.</li>
          <li><span style={strong}>Banned.</span> You can no longer sign in. Because you cannot reach your profile, a banned member who wants their account deleted should use the {contact}.</li>
        </ul>
        <p style={body}>Every one of these actions is recorded with a reason by the administrator who took it.</p>

        <h2 style={heading}>IF AN ADMINISTRATOR SCHEDULES YOUR ACCOUNT FOR DELETION</h2>
        <p style={body}>
          In some cases an administrator can schedule an account for deletion, for example after a ban. This follows the same 7-day period, and we email
          you a notice when it is set. You have those 7 days to appeal.
        </p>
        <p style={body}>
          To appeal, use the {contact} and choose <span style={strong}>Account deletion request or appeal</span>. Give your username and the email
          address on the account. We only act on requests we can match to that email address, and we reply to that address only. If you can still
          sign in, your profile shows the scheduled date.
        </p>
        <p style={body}>
          In the most serious cases, such as illegal content, an account may be removed immediately without the 7-day period. This is rare, and
          is only done once any referral to the authorities has been dealt with.
        </p>

        <h2 style={heading}>REPORTING A MEMBER</h2>
        <p style={body}>
          If a member is breaking the rules, use the {contact} and choose <span style={strong}>Report a member / request a ban</span>.
          Give their username and tell us what happened, with links or details that help us check. Please do not include anything you would not want
          us to hold.
        </p>
        <p style={body}>
          A report is only used to review the member&apos;s conduct. We may not be able to tell you what happened as a result, as that can involve
          another person&apos;s private information.
        </p>

        <h2 style={heading}>CHANGING YOUR USERNAME</h2>
        <p style={body}>
          You can change your username from your profile. It must be 3 to 20 characters of letters, numbers, underscores or hyphens, and it cannot
          match a name that is already taken or one that belonged to an account that has been deleted.
        </p>

        <h2 style={heading}>STILL STUCK?</h2>
        <p style={body}>
          Use the {contact}. For privacy or data requests, choose <span style={strong}>Privacy or data request</span>. Our{' '}
          <Link href="/privacy" style={link}>Privacy Notice</Link> and <Link href="/terms" style={link}>Terms of Use</Link> explain the rules in full.
        </p>
      </article>
    </>
  )
}
