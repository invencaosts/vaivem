/** Adicionais e entregas de exemplo nas duas lojas fictícias. Só acrescenta, e não repete o que já existe. */
import { and, asc, eq, inArray, like } from 'drizzle-orm'
import { pathToFileURL } from 'node:url'
import { claimDelivery } from '../server/deliveries'
import { getOptionsByProduct, saveOptionGroup, type OptionGroupInput } from '../server/options'
import { advanceOrder, createOrder } from '../server/orders'
import { saveUser } from '../server/users'
import { createDb, type Db } from './client'
import { DEMO_SLUGS, localUrl } from './history'
import { optionGroups, orders, products, stores, users } from './schema'

type Demo = Pick<OptionGroupInput, 'name' | 'min' | 'max'> & { products: string[]; options: [string, number][] }
const GROUPS: Record<string, Demo[]> = {
  folhaviva: [
    { name: 'Proteína', min: 1, max: 1, products: ['Bowl coreano', 'Tigela da horta'], options: [['Frango grelhado', 0], ['Tofu', 0], ['Salmão', 1200]] },
    { name: 'Turbine sua tigela', min: 0, max: 3, products: ['Bowl coreano', 'Tigela da horta'], options: [['Abacate', 500], ['Ovo', 300], ['Castanhas', 450], ['Queijo feta', 600]] },
  ],
  brasa: [
    { name: 'Ponto da carne', min: 1, max: 1, products: ['Brasa clássico', 'Triplo bacon'], options: [['Mal passado', 0], ['Ao ponto', 0], ['Bem passado', 0]] },
    { name: 'Turbine seu burger', min: 0, max: 4, products: ['Brasa clássico', 'Triplo bacon'], options: [['Bacon', 500], ['Cheddar', 400], ['Ovo', 300], ['Cebola caramelizada', 350]] },
    { name: 'Tamanho', min: 1, max: 1, products: ['Fritas com parmesão'], options: [['Individual', 0], ['Para dividir', 1200]] },
  ],
}

const demoStores = (db: Db) => db.select().from(stores).where(inArray(stores.slug, DEMO_SLUGS))

export async function addDemoOptions(db: Db) {
  for (const store of await demoStores(db)) {
    const [existing] = await db.select({ id: optionGroups.id }).from(optionGroups).where(eq(optionGroups.storeId, store.id)).limit(1)
    if (existing) continue
    const menu = await db.select({ id: products.id, name: products.name }).from(products).where(eq(products.storeId, store.id))
    for (const group of GROUPS[store.slug] ?? []) {
      const productIds = menu.filter((p) => group.products.includes(p.name)).map((p) => p.id)
      if (productIds.length === 0) continue
      await saveOptionGroup(db, store.id, null, {
        name: group.name, min: group.min, max: group.max, productIds,
        options: group.options.map(([name, priceCents]) => ({ id: null, name, priceCents, active: true })),
      })
    }
    console.log(`${store.name}: adicionais de exemplo`)
  }
}

const CLIENTS = [
  ['Marina', 'Avenida Álvaro Otacílio', '3500', 'Ponta Verde', '57035180', 'Apto 302', 'Prédio em frente à praia'],
  ['Rodrigo', 'Avenida Fernandes Lima', '1200', 'Farol', '57055000', null, 'Portão azul'],
  ['Tainá', 'Avenida Doutor Júlio Marques Luz', '890', 'Jatiúca', '57035700', 'Bloco B', null],
  ['Caio', 'Avenida Professor Sandoval Arroxelas', '420', 'Ponta Verde', '57035230', null, null],
  ['Lívia', 'Avenida Tomás Espíndola', '326', 'Farol', '57051000', 'Sala 12', 'Tocar o interfone'],
] as const

/** Três pedidos prontos para sair e dois na rua com o administrador da loja. */
export async function addDemoDeliveries(db: Db) {
  for (const store of await demoStores(db)) {
    const [open] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.storeId, store.id), eq(orders.fulfillmentType, 'DELIVERY'), like(orders.customerName, '%(exemplo)'), inArray(orders.status, ['READY', 'OUT_FOR_DELIVERY'])))
      .limit(1)
    const [courier] = await db.select().from(users).where(and(eq(users.storeId, store.id), eq(users.role, 'MASTER'))).limit(1)
    const menu = await db.select().from(products).where(and(eq(products.storeId, store.id), eq(products.active, true))).orderBy(asc(products.position), asc(products.name))
    if (open || !courier || menu.length === 0) continue
    // Só produtos sem estoque controlado: exemplo não mexe no estoque de ninguém.
    const free = menu.filter((p) => p.stock === null)
    const optionsOf = await getOptionsByProduct(db, store.id)
    let created = 0
    for (const [index, [name, street, number, district, zipCode, complement, reference]] of CLIENTS.entries()) {
      const picked = [free[index % free.length], free[(index + 2) % free.length]].filter((p, i, all) => p && all.indexOf(p) === i)
      if (picked.length === 0) continue
      const cash = index % 2 === 1 && store.paymentMethods.includes('CASH')
      const order = await createOrder(db, store.id, {
        idempotencyKey: crypto.randomUUID(),
        customerName: `${name} (exemplo)`, customerPhone: `829990001${String(index).padStart(2, '0')}`,
        fulfillmentType: 'DELIVERY', paymentMethod: cash ? 'CASH' : store.paymentMethods[0], changeForCents: cash ? 30000 : null,
        address: { zipCode, street, number, district, city: 'Maceió', state: 'AL', complement, reference },
        notes: index === 0 ? 'Pode deixar na portaria' : null,
        items: picked.map((p) => ({
          productId: p.id, quantity: 1 + (index % 2),
          // Obrigatórias, mais um extra nos grupos opcionais.
          optionIds: (optionsOf.get(p.id) ?? []).flatMap((g) => g.options.slice(0, Math.max(1, g.min)).map((o) => o.id)),
        })),
      })
      await advanceOrder(db, store.id, order.id, 'READY')
      if (index >= 3) await claimDelivery(db, store.id, courier.id, order.id)
      created += 1
    }
    console.log(`${store.name}: ${created} entregas de exemplo`)
  }
}

/** Dois entregadores para ver a escolha e as cores no quadro. Senha igual à do administrador de exemplo. */
export async function addDemoCouriers(db: Db) {
  for (const store of await demoStores(db)) {
    const team = await db.select().from(users).where(eq(users.storeId, store.id))
    const master = team.find((u) => u.role === 'MASTER')
    if (!master) continue
    for (const [name, email] of [['Beto Lima (exemplo)', 'beto@vaivem.test'], ['Lia Souza (exemplo)', 'lia@vaivem.test']]) {
      if (team.some((u) => u.email === email)) continue
      await saveUser(db, store.id, master.id, null, { name, email, role: 'COURIER', permissions: ['deliveries'], active: true, password: 'vaivem-demo' })
      console.log(`${store.name}: ${name}`)
    }
  }
}

async function main() {
  const { db, close } = createDb(localUrl())
  await addDemoOptions(db).then(() => addDemoDeliveries(db)).then(() => addDemoCouriers(db)).finally(close)
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) void main()
