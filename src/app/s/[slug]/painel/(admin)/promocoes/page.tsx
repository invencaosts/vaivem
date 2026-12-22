import { PromotionManager } from '@/components/admin/promotion-manager'
import { getDb } from '@/db'
import { promotionStatus } from '@/domain/promotions'
import { getCatalog } from '@/server/admin'
import { requireAdmin } from '@/server/auth'
import { listPromotions } from '@/server/promotions'

export default async function PromotionsPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'catalog')
  const [{ products, categories }, promotions] = await Promise.all([getCatalog(store.id), listPromotions(getDb(), store.id)])
  const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: store.timeZone })
  return (
    <PromotionManager
      today={calendar.format(new Date())}
      products={products.map(({ id, name, priceCents, categoryId }) => ({ id, name, priceCents, categoryId }))}
      categories={categories.map(({ id, name }) => ({ id, name }))}
      promotions={promotions.map((p) => ({
        id: p.id, name: p.name, scope: p.scope, kind: p.kind, value: p.value, active: p.active,
        startsOn: calendar.format(p.startsAt),
        // O fim guardado é a meia-noite seguinte ao último dia.
        endsOn: p.endsAt && calendar.format(new Date(p.endsAt.getTime() - 1000)),
        status: promotionStatus(p),
        targetIds: [...p.productIds, ...p.categoryIds],
      }))}
    />
  )
}
