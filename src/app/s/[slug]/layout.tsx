import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Toaster } from '@/components/ui/sonner'
import { themeCss } from '@/lib/color'
import { getStore } from '@/server/storefront'

// Preço, estoque e horário mudam a qualquer momento.
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: LayoutProps<'/s/[slug]'>): Promise<Metadata> {
  const store = await getStore((await params).slug)
  if (!store) return { title: 'Loja não encontrada' }
  return {
    title: { default: store.name, template: `%s | ${store.name}` },
    ...(store.logoUrl && { icons: { icon: store.logoUrl } }),
    description: store.tagline ?? `Peça online na ${store.name}`,
  }
}

export default async function StoreLayout({ children, params }: LayoutProps<'/s/[slug]'>) {
  const store = await getStore((await params).slug)
  if (!store) notFound()
  return (
    <>
      {/* Em :root para valer também em janelas e avisos, que ficam fora desta árvore. */}
      <style dangerouslySetInnerHTML={{ __html: themeCss(store.brandColor) }} />
      {children}
      <Toaster position="top-center" duration={1600} />
    </>
  )
}
