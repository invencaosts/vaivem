import { OptionManager } from '@/components/admin/option-manager'
import { getDb } from '@/db'
import { getCatalog } from '@/server/admin'
import { requireAdmin } from '@/server/auth'
import { listOptionGroups } from '@/server/options'

export default async function OptionsPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'catalog')
  const [groups, { products }] = await Promise.all([listOptionGroups(getDb(), store.id), getCatalog(store.id)])
  return <OptionManager groups={groups} products={products.map(({ id, name, priceCents }) => ({ id, name, priceCents }))} />
}
