import type { Metadata } from 'next'
import LegalDocument from '@/components/LegalDocument'

export const metadata: Metadata = { title: 'Privacy Notice — Maverick Guitars Registry' }

export default function PrivacyPage() {
  return <LegalDocument file="privacy-notice.md" current="/privacy" />
}
