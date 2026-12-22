import { and, eq, inArray, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { products } from '../db/schema'
import { DomainError } from '../domain/errors'

export const MAX_STOCK = 1_000_000

/** Soma as quantidades ao estoque atual, tudo ou nada. Quem não controlava estoque passa a controlar. */
export async function addStock(db: Db, storeId: string, entries: { productId: string; quantity: number }[]) {
  const totals = new Map<string, number>()
  for (const { productId, quantity } of entries) totals.set(productId, (totals.get(productId) ?? 0) + quantity)
  if (totals.size === 0) throw new DomainError('ESTOQUE', 'Escolha ao menos um produto.')
  await db.transaction(async (tx) => {
    // Trava na mesma ordem do pedido, para uma entrada e uma venda não se bloquearem.
    const found = await tx
      .select({ id: products.id, name: products.name, stock: products.stock })
      .from(products)
      .where(and(eq(products.storeId, storeId), inArray(products.id, [...totals.keys()])))
      .orderBy(products.id)
      .for('update')
    if (found.length !== totals.size) throw new DomainError('ESTOQUE', 'Um dos produtos não existe mais. Atualize a tela.')
    for (const product of found) {
      const quantity = totals.get(product.id)!
      if ((product.stock ?? 0) + quantity > MAX_STOCK) throw new DomainError('ESTOQUE', `Quantidade alta demais para ${product.name}.`)
      await tx.update(products).set({ stock: sql`coalesce(${products.stock}, 0) + ${quantity}` }).where(eq(products.id, product.id))
    }
  })
  return totals.size
}
