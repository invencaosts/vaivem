import { and, asc, count, eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { categories, products } from '../db/schema'
import { DomainError } from '../domain/errors'

const owned = (storeId: string, id: string) =>
  and(eq(categories.id, id), eq(categories.storeId, storeId))

/** Sobe ou desce uma posição, renumerando a lista para não sobrar empate. */
export async function moveCategory(db: Db, storeId: string, id: string, direction: 'up' | 'down') {
  await db.transaction(async (tx) => {
    const list = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.storeId, storeId))
      .orderBy(asc(categories.position), asc(categories.name))
      .for('update')
    const from = list.findIndex((c) => c.id === id)
    const to = from + (direction === 'up' ? -1 : 1)
    if (from < 0 || !list[to]) return
    ;[list[from], list[to]] = [list[to], list[from]]
    for (const [position, category] of list.entries()) {
      await tx.update(categories).set({ position }).where(eq(categories.id, category.id))
    }
  })
}

/** Categoria com produtos só sai se eles forem para outra. */
export async function deleteCategory(db: Db, storeId: string, id: string, moveTo: string | null) {
  await db.transaction(async (tx) => {
    const [category] = await tx.select().from(categories).where(owned(storeId, id)).for('update')
    if (!category) throw new DomainError('CATEGORIA', 'Categoria não encontrada.')
    const inside = and(eq(products.categoryId, id), eq(products.storeId, storeId))
    const [{ total }] = await tx.select({ total: count() }).from(products).where(inside)
    if (total > 0) {
      const [target] =
        moveTo && moveTo !== id ? await tx.select().from(categories).where(owned(storeId, moveTo)) : []
      if (!target) throw new DomainError('CATEGORIA', 'Escolha para onde vão os produtos.')
      await tx.update(products).set({ categoryId: target.id }).where(inside)
    }
    await tx.delete(categories).where(owned(storeId, id))
  })
}
