import { ProductList } from '@/components/admin/product-list'
import { getCatalog } from '@/server/admin'
import { requireAdmin } from '@/server/auth'

export default async function ProductsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ categoria?: string; editar?: string }> }) {
  const store = await requireAdmin((await params).slug, 'catalog')
  const [{ categories, products, optionGroups }, { categoria, editar }] = await Promise.all([getCatalog(store.id), searchParams])
  return (
    <ProductList
      key={`${categoria}-${editar}`}
      products={products}
      optionGroups={optionGroups}
      categories={categories.map(({ id, name }) => ({ id, name }))}
      initialCategory={categories.some((c) => c.id === categoria) ? (categoria ?? null) : null}
      initialEditing={products.some((p) => p.id === editar) ? (editar ?? null) : null}
    />
  )
}
