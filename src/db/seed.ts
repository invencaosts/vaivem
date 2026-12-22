/** Duas lojas fictícias para desenvolvimento. Recria só elas. */
import { inArray } from 'drizzle-orm'
import { createDb } from './client'
import { slugify } from '../domain/slug'
import { hashPassword } from '../server/password'
import { addDemoOptions } from './demo'
import { addHistory, localUrl } from './history'
import { categories, deliveryRegions, orderItems, products, promotions, promotionTargets, stores, users } from './schema'

const { db, close } = createDb(localUrl())

const DEMO = [
  {
    store: {
      slug: 'folhaviva', name: 'Folha Viva', brandColor: '#0f7a45', coverUrl: '/demo/avocado.jpg',
      headline: 'Almoço leve, feito na hora', tagline: 'Tigelas, saladas e sucos com entrega própria.',
      prepTime: '30 a 40 min', minimumOrderCents: 2000, freeDeliveryFromCents: 12000,
      paymentMethods: ['PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'CASH'] as const,
      addressLine: 'Av. Exemplo, 100, Ponta Verde',
    },
    regions: [['Ponta Verde', 500], ['Jatiúca', 700], ['Farol', 900]] as const,
    menu: [
      ['Tigelas', [
        ['Frango e ovos', 'Milho, tomate e repolho roxo', 3690, 'frango'],
        ['Bowl coreano', 'Arroz, ovo, cenoura e kimchi', 3990, 'coreano'],
        ['Tigela da horta', 'Abacate, grão-de-bico e tomate', 3490, 'capa'],
      ]],
      ['Saladas', [
        ['Salada de romã', 'Espinafre, abacate e romã', 3390, 'roma'],
        ['Salada colorida', 'Folhas, cenoura, rabanete e pepino', 2990, 'horta'],
      ]],
      ['Sucos', [['Suco de laranja', 'Feito na hora, 400 ml', 1200, 'suco']]],
    ] as const,
  },
  {
    store: {
      slug: 'brasa', name: 'Brasa Burger', brandColor: '#d63c00', coverUrl: '/demo/capa-burger.jpg',
      headline: 'Hoje tem burger na brasa', tagline: 'Pão macio, carne alta e fritas crocantes.',
      prepTime: '35 a 45 min', deliveryFeeCents: 600,
      paymentMethods: ['PIX', 'CASH'] as const, addressLine: 'Rua Exemplo, 50, Centro',
    },
    regions: [] as const,
    menu: [
      ['Burgers', [
        ['Brasa clássico', 'Queijo, picles, alface e molho', 3790, 'classico'],
        ['Triplo bacon', 'Três carnes, queijo e bacon', 4490, 'triplo'],
      ]],
      ['Porções', [['Fritas com parmesão', 'Porção individual', 2200, 'fritas']]],
      ['Bebidas', [['Milk-shake de cookies', '400 ml', 2190, 'shake']]],
    ] as const,
  },
]

const LOGIN = { email: 'demo@vaivem.test', password: 'vaivem-demo' }

async function main() {
  await db.transaction(async (tx) => {
  const old = await tx
    .select({ id: stores.id })
    .from(stores)
    .where(inArray(stores.slug, DEMO.map((d) => d.store.slug)))
  if (old.length > 0) {
    const ids = old.map((s) => s.id)
    await tx.delete(orderItems).where(inArray(orderItems.storeId, ids))
    await tx.delete(products).where(inArray(products.storeId, ids))
    await tx.delete(stores).where(inArray(stores.id, ids))
  }
  for (const demo of DEMO) {
    const [store] = await tx
      .insert(stores)
      .values({ ...demo.store, paymentMethods: [...demo.store.paymentMethods] })
      .returning()
    await tx.insert(users).values({
      storeId: store.id,
      name: 'Conta demo',
      role: 'MASTER',
      email: LOGIN.email,
      passwordHash: await hashPassword(LOGIN.password),
    })
    for (const [name, feeCents] of demo.regions) {
      await tx
        .insert(deliveryRegions)
        .values({ storeId: store.id, name, city: 'Maceió', state: 'AL', feeCents })
    }
    for (const [position, [name, items]] of demo.menu.entries()) {
      const [category] = await tx
        .insert(categories)
        .values({ storeId: store.id, name, slug: slugify(name), position })
        .returning()
      for (const [order, [title, description, priceCents, image]] of items.entries()) {
        const [product] = await tx
          .insert(products)
          .values({
            storeId: store.id, categoryId: category.id, name: title, slug: slugify(title),
            description, priceCents, imageUrl: `/demo/${image}.jpg`, position: order,
          })
          .returning()
        if (title === 'Brasa clássico') {
          const [promo] = await tx.insert(promotions).values({
            storeId: store.id, name: 'Clássico em oferta', scope: 'PRODUCTS', kind: 'PRICE', value: 3290,
            startsAt: new Date(), endsAt: new Date(Date.now() + 365 * 86_400_000),
          }).returning()
          await tx.insert(promotionTargets).values({ storeId: store.id, promotionId: promo.id, productId: product.id })
        }
      }
    }
  }
})
await addHistory(db, DEMO.map((d) => d.store.slug))
await addDemoOptions(db)
  await close()
  console.log('Lojas de exemplo: http://folhaviva.localhost:3000 e http://brasa.localhost:3000')
  console.log(`Painel em /painel: ${LOGIN.email} / ${LOGIN.password}`)
}

void main()
