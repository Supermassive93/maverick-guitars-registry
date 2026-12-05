import type { Metadata } from 'next'
import LegalDocument from '@/components/LegalDocument'

export const metadata: Metadata = { title: 'Terms of Use — Maverick Guitars Registry' }

export default function TermsPage() {
  return <LegalDocument file="terms-of-use.md" current="/terms" />
}
