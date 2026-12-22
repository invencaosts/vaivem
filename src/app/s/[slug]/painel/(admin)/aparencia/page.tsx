import { ExternalLink } from 'lucide-react'
import { AppearanceForm } from '@/components/admin/appearance-form'
import { PageHeader } from '@/components/admin/page-header'
import { formatBRL } from '@/domain/money'
import { requireAdmin } from '@/server/auth'
import { getMenu } from '@/server/storefront'

export default async function AppearancePage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'site')
  const product = (await getMenu(store.id))[0]?.products[0]
  const { name, headline, tagline, addressLine, brandColor, coverUrl, logoUrl } = store
  return (
    <>
      <PageHeader title="Meu site" description="Do jeito que o cliente vê.">
        <a href="/" target="_blank" rel="noreferrer" className="flex h-12 items-center gap-2 rounded-full bg-white px-6 font-bold outline-ring focus-visible:outline-2">
          <ExternalLink aria-hidden className="size-5" /> Ver loja
        </a>
      </PageHeader>
      <AppearanceForm
        store={{ name, headline, tagline, addressLine, brandColor, coverUrl, logoUrl }}
        product={product ? { name: product.name, price: formatBRL(product.priceCents), imageUrl: product.imageUrl } : null}
      />
    </>
  )
}
