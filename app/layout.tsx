import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Apartment Investment Analyzer',
  description: 'Analyze Finn.no apartment listings for rental yield and investment potential',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
