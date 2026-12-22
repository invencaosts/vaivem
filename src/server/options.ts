import { and, asc, eq, inArray, notInArray } from 'drizzle-orm'
import type { Db, Tx } from '../db/client'
import { optionGroups, options, productOptionGroups, products } from '../db/schema'
import { DomainError } from '../domain/errors'
import type { OptionGroup } from '../domain/options'

/** Todos os grupos da loja, com as opções em falta também. É a leitura do painel. */
export async function listOptionGroups(db: Db | Tx, storeId: string) {
  const [groups, choices, links] = await Promise.all([
    db.select().from(optionGroups).where(eq(optionGroups.storeId, storeId)).orderBy(asc(optionGroups.createdAt), asc(optionGroups.id)),
    db.select().from(options).where(eq(options.storeId, storeId)).orderBy(asc(options.position), asc(options.id)),
    db.select().from(productOptionGroups).where(eq(productOptionGroups.storeId, storeId)),
  ])
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    min: group.min,
    max: group.max,
    options: choices.filter((o) => o.groupId === group.id).map(({ id, name, priceCents, active }) => ({ id, name, priceCents, active })),
    productIds: links.filter((l) => l.groupId === group.id).map((l) => l.productId),
  }))
}
export type OptionGroupRow = Awaited<ReturnType<typeof listOptionGroups>>[number]

/** Grupos que o cliente vê em cada produto. Vitrine e fechamento do pedido usam esta mesma leitura. */
export async function getOptionsByProduct(db: Db | Tx, storeId: string) {
  const byProduct = new Map<string, OptionGroup[]>()
  for (const { productIds, options: all, ...group } of await listOptionGroups(db, storeId)) {
    const available = all.filter((o) => o.active).map(({ id, name, priceCents }) => ({ id, name, priceCents }))
    if (available.length === 0) continue
    for (const id of productIds) byProduct.set(id, [...(byProduct.get(id) ?? []), { ...group, options: available }])
  }
  // Escolha obrigatória primeiro: é a que impede de continuar.
  for (const list of byProduct.values()) list.sort((a, b) => Number(b.min > 0) - Number(a.min > 0))
  return byProduct
}

export interface OptionGroupInput {
  name: string
  min: number
  max: number
  productIds: string[]
  options: { id: string | null; name: string; priceCents: number; active: boolean }[]
}

export async function saveOptionGroup(db: Db, storeId: string, id: string | null, input: OptionGroupInput) {
  const fail = (message: string) => new DomainError('ADICIONAIS', message)
  if (input.options.length === 0) throw fail('Coloque ao menos uma opção.')
  if (input.max < 1 || input.max < input.min) throw fail('O máximo não pode ser menor que o mínimo.')
  if (input.min > input.options.length) throw fail('O mínimo é maior que o número de opções.')
  const productIds = [...new Set(input.productIds)]

  return db.transaction(async (tx) => {
    const data = { name: input.name, min: input.min, max: input.max }
    const [group] = id
      ? await tx.update(optionGroups).set(data).where(and(eq(optionGroups.id, id), eq(optionGroups.storeId, storeId))).returning()
      : await tx.insert(optionGroups).values({ ...data, storeId }).returning()
    if (!group) throw fail('Grupo não encontrado. Atualize a tela.')

    // O id das opções mantidas não muda, para as sacolas abertas continuarem valendo.
    const kept = input.options.flatMap((o) => o.id ?? [])
    const mine = and(eq(options.groupId, group.id), eq(options.storeId, storeId))
    await tx.delete(options).where(kept.length ? and(mine, notInArray(options.id, kept)) : mine)
    for (const [position, { id: optionId, ...values }] of input.options.entries()) {
      if (!optionId) {
        await tx.insert(options).values({ ...values, position, storeId, groupId: group.id })
        continue
      }
      const updated = await tx.update(options).set({ ...values, position }).where(and(mine, eq(options.id, optionId))).returning()
      if (updated.length === 0) throw fail('Uma opção foi excluída em outra tela. Atualize e tente de novo.')
    }

    if (productIds.length > 0) {
      const found = await tx.select({ id: products.id }).from(products).where(and(eq(products.storeId, storeId), inArray(products.id, productIds)))
      if (found.length !== productIds.length) throw fail('Um dos produtos não existe mais. Atualize a tela.')
    }
    await tx.delete(productOptionGroups).where(eq(productOptionGroups.groupId, group.id))
    if (productIds.length > 0) {
      await tx.insert(productOptionGroups).values(productIds.map((productId) => ({ storeId, groupId: group.id, productId })))
    }
    return group.id
  })
}

/** Troca os grupos de um produto, a partir do cadastro dele. */
export async function setProductGroups(tx: Tx, storeId: string, productId: string, ids: string[]) {
  const groupIds = [...new Set(ids)]
  if (groupIds.length > 0) {
    const found = await tx.select({ id: optionGroups.id }).from(optionGroups).where(and(eq(optionGroups.storeId, storeId), inArray(optionGroups.id, groupIds)))
    if (found.length !== groupIds.length) throw new DomainError('ADICIONAIS', 'Um grupo de adicionais não existe mais. Atualize a tela.')
  }
  await tx.delete(productOptionGroups).where(and(eq(productOptionGroups.productId, productId), eq(productOptionGroups.storeId, storeId)))
  if (groupIds.length > 0) await tx.insert(productOptionGroups).values(groupIds.map((groupId) => ({ storeId, groupId, productId })))
}
