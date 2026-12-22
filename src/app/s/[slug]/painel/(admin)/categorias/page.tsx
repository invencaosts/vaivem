import { CategoryList } from '@/components/admin/category-list'
import { getCatalog } from '@/server/admin'
import { requireAdmin } from '@/server/auth'

export default async function CategoriesPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'catalog')
  const { categories, products } = await getCatalog(store.id)
  return (
    <CategoryList
      categories={categories.map(({ id, name, active }) => {
        const inside = products.filter((p) => p.categoryId === id)
        return { id, name, active, total: inside.length, images: inside.filter((p) => p.imageUrl).slice(0, 3).map((p) => p.imageUrl) }
      })}
    />
  )
}
