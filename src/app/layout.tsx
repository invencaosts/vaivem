import type { Metadata } from 'next'
import { Figtree, Gabarito } from 'next/font/google'
import { BRAND, BRAND_COLOR } from '@/lib/brand'
import { themeCss } from '@/lib/color'
import './globals.css'

const figtree = Figtree({ variable: '--font-figtree', subsets: ['latin'] })
const gabarito = Gabarito({ variable: '--font-gabarito', subsets: ['latin'] })

export const metadata: Metadata = {
  title: BRAND,
  description: 'Um site de delivery para cada loja.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className={`${figtree.variable} ${gabarito.variable} h-full scroll-smooth antialiased motion-reduce:scroll-auto`}>
      <body className="flex min-h-full flex-col">
        <style dangerouslySetInnerHTML={{ __html: themeCss(BRAND_COLOR) }} />
        {children}
      </body>
    </html>
  )
}
