import { RegionManager } from '@/components/admin/region-manager'
import { requireAdmin } from '@/server/auth'
import { getRegions } from '@/server/storefront'

// A consulta ao mapa de uma cidade nova pode passar de 20 segundos.
export const maxDuration = 60

export default async function RegionsPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'delivery')
  return (
    <>
      <h1 className="mb-6 text-4xl font-extrabold">Bairros atendidos</h1>
      <RegionManager regions={await getRegions(store.id)} fixedFeeCents={store.deliveryFeeCents} />
    </>
  )
}
