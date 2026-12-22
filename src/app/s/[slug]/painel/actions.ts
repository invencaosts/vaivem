'use server'

import { and, eq, sql, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z, ZodError } from 'zod'
import { getDb } from '@/db'
import { businessHours, categories, deliveryRegions, optionGroups, orderItems, products, promotions, stores } from '@/db/schema'
import { can, PERMISSIONS, ROLES, type Permission } from '@/domain/access'
import { DomainError } from '@/domain/errors'
import { toIntervals } from '@/domain/hours-form'
import { FULFILLMENT_TYPES, ORDER_STATUSES, PAYMENT_METHODS } from '@/domain/order'
import type { CityMap } from '@/domain/places'
import { PROMOTION_KINDS, PROMOTION_SCOPES } from '@/domain/promotions'
import { getOrderDetails, type OrderDetails } from '@/server/admin'
import { saveOptionGroup, setProductGroups, type OptionGroupInput } from '@/server/options'
import { savePromotion } from '@/server/promotions'
import { slugify } from '@/domain/slug'
import { getSession, login, logout } from '@/server/auth'
import { deleteCategory, moveCategory } from '@/server/categories'
import { getCityMap } from '@/server/city-map'
import { disconnect, getQrCode } from '@/server/evolution'
import { syncWhatsapp } from '@/server/whatsapp'
import { assignCourier, claimDeliveries, finishDelivery, ordersOnRoad, planCourierRoute } from '@/server/deliveries'
import { saveImage } from '@/server/images'
import { advanceOrder, transitionOrder } from '@/server/orders'
import { getStore } from '@/server/storefront'
import { addStock, MAX_STOCK } from '@/server/stock'
import { deleteUser, saveUser } from '@/server/users'

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string }
type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>
type Store = Session['store']

/** Toda ação do painel passa por aqui: exige sessão com acesso à área e entrega a loja dela. */
async function asAdmin(
  area: Permission | 'master',
  run: (store: Store, user: Session['user']) => Promise<string | void>
): Promise<ActionResult> {
  const session = await getSession()
  if (!session) return { ok: false, error: 'Sua sessão terminou. Entre de novo.' }
  const { store, user } = session
  if (area === 'master' ? user.role !== 'MASTER' : !can(user, area)) {
    return { ok: false, error: 'Seu usuário não tem acesso a isso.' }
  }
  try {
    const message = await run(store, user)
    revalidatePath('/', 'layout')
    return { ok: true, message: message ?? undefined }
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message }
    if (error instanceof ZodError) return { ok: false, error: error.issues[0].message }
    console.error('falha no painel', error)
    return { ok: false, error: 'Não foi possível salvar. Tente de novo.' }
  }
}

const text = (max: number, required?: string) =>
  z.preprocess((v) => (typeof v === 'string' ? v : ''), z.string().trim().min(required ? 1 : 0, required).max(max, 'Texto longo demais.'))
const optional = (max: number) => text(max).transform((v) => v || null)
/** Campo de dinheiro com máscara: só os dígitos, já em centavos. */
const cents = z.preprocess(
  (v) => (typeof v === 'string' ? v.replace(/\D/g, '') : ''),
  z.string().transform((v) => (v ? Number(v) : null)).pipe(z.number().int().max(100_000_000, 'Valor alto demais.').nullable())
)
const uuid = z.uuid('Registro inválido.')

export async function signIn(slug: string, form: FormData): Promise<ActionResult> {
  const store = await getStore(String(slug))
  const email = String(form.get('email') ?? '').slice(0, 200)
  const password = String(form.get('password') ?? '').slice(0, 200)
  if (!store || !(await login(store.id, email, password))) {
    return { ok: false, error: 'E-mail ou senha incorretos.' }
  }
  redirect('/painel')
}

export async function signOut() {
  await logout()
  redirect('/painel/login')
}

export async function moveOrder(orderId: string, to: string): Promise<ActionResult> {
  return asAdmin('orders', async (store) => {
    const target = z.enum(ORDER_STATUSES).parse(to)
    if (target === 'OUT_FOR_DELIVERY') throw new DomainError('ENTREGA', 'Escolha quem vai levar o pedido.')
    const move = target === 'CANCELLED' || target === 'REJECTED' ? transitionOrder : advanceOrder
    await move(getDb(), store.id, uuid.parse(orderId), target)
  })
}

/** `busy`: a pessoa já está na rua com esses pedidos; repita com `confirmed` para adicionar mesmo assim. */
export type RoadResult = ActionResult & { busy?: number[] }

export async function assignOrder(orderId: string, courierId: string, confirmed = false): Promise<RoadResult> {
  let busy: number[] | null = null
  const result = await asAdmin('orders', async (store) => {
    busy = await assignCourier(getDb(), store.id, uuid.parse(orderId), uuid.parse(courierId), confirmed === true)
  })
  return result.ok && busy ? { ok: false, error: 'Confirme para adicionar.', busy } : result
}

export async function setAcceptingOrders(accepting: boolean): Promise<ActionResult> {
  return asAdmin('orders', async (store) => {
    await getDb().update(stores).set({ acceptingOrders: accepting === true }).where(eq(stores.id, store.id))
  })
}

export async function setProductActive(id: string, active: boolean): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    await getDb()
      .update(products)
      .set({ active: active === true })
      .where(and(eq(products.id, uuid.parse(id)), eq(products.storeId, store.id)))
  })
}

export async function saveCategory(form: FormData): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    const db = getDb()
    const name = text(60, 'Informe o nome da categoria.').parse(form.get('name'))
    const id = form.get('id')
    if (id) {
      await db
        .update(categories)
        .set({
          name,
          active: form.get('active') === 'on',
        })
        .where(and(eq(categories.id, uuid.parse(id)), eq(categories.storeId, store.id)))
      return 'Categoria salva'
    }
    const created = await db
      .insert(categories)
      .values({
        storeId: store.id,
        name,
        slug: slugify(name),
        position: sql`(select coalesce(max(posicao), 0) + 1 from categorias where loja_id = ${store.id})`,
      })
      .onConflictDoNothing()
      .returning()
    if (created.length === 0) throw new DomainError('CATEGORIA_REPETIDA', 'Já existe uma categoria parecida.')
    return 'Categoria criada'
  })
}

export async function reorderCategory(id: string, direction: 'up' | 'down'): Promise<ActionResult> {
  return asAdmin('catalog', (store) =>
    moveCategory(getDb(), store.id, uuid.parse(id), direction === 'up' ? 'up' : 'down')
  )
}

export async function setCategoryActive(id: string, active: boolean): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    await getDb()
      .update(categories)
      .set({ active: active === true })
      .where(and(eq(categories.id, uuid.parse(id)), eq(categories.storeId, store.id)))
  })
}

export async function removeCategory(id: string, form: FormData): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    const moveTo = form.get('moveTo')
    await deleteCategory(getDb(), store.id, uuid.parse(id), moveTo ? uuid.parse(moveTo) : null)
    return 'Categoria excluída'
  })
}

export async function removeProduct(id: string): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    const db = getDb()
    const productId = uuid.parse(id)
    const [sold] = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .where(and(eq(orderItems.productId, productId), eq(orderItems.storeId, store.id)))
      .limit(1)
    if (sold) {
      throw new DomainError('PRODUTO', 'Este produto já foi vendido e faz parte do histórico. Tire do cardápio em vez de excluir.')
    }
    await db.delete(products).where(and(eq(products.id, productId), eq(products.storeId, store.id)))
    return 'Produto excluído'
  })
}

export async function saveProduct(id: string | null, form: FormData): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    const stock = String(form.get('stock') ?? '').trim()
    const data = {
      name: text(120, 'Informe o nome do produto.').parse(form.get('name')),
      description: optional(500).parse(form.get('description')),
      categoryId: z.uuid('Escolha uma categoria.').parse(form.get('categoryId')),
      stock: stock ? z.coerce.number('Estoque inválido.').int('Estoque inválido.').min(0, 'Estoque inválido.').max(1_000_000).parse(stock) : null,
      active: form.get('active') === 'on',
    }
    const priceCents = cents.parse(form.get('price'))
    if (!priceCents) throw new DomainError('SEM_PRECO', 'Informe o preço.')
    const db = getDb()
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, data.categoryId), eq(categories.storeId, store.id)))
    if (!category) throw new DomainError('CATEGORIA', 'Escolha uma categoria.')
    const imageUrl = await saveImage(form.get('image'))

    await db.transaction(async (tx) => {
      let productId = id && uuid.parse(id)
      if (productId) {
        const updated = await tx
          .update(products)
          .set({ ...data, priceCents, ...(imageUrl && { imageUrl }) })
          .where(and(eq(products.id, productId), eq(products.storeId, store.id)))
          .returning({ id: products.id })
        if (updated.length === 0) throw new DomainError('PRODUTO', 'Produto não encontrado.')
      } else {
        const base = slugify(data.name)
        const values = { ...data, storeId: store.id, priceCents, imageUrl }
        const [created] = await tx.insert(products).values({ ...values, slug: base }).onConflictDoNothing().returning()
        productId = (
          created ??
          (await tx
            .insert(products)
            .values({ ...values, slug: `${base}-${crypto.randomUUID().slice(0, 6)}` })
            .returning())[0]
        ).id
      }
      await setProductGroups(tx, store.id, productId, z.array(uuid).max(50).parse(form.getAll('optionGroup')))
    })
    return 'Produto salvo'
  })
}

export async function saveAppearance(form: FormData): Promise<ActionResult> {
  return asAdmin('site', async (store) => {
    const data = {
      name: text(80, 'Informe o nome da loja.').parse(form.get('name')),
      headline: optional(80).parse(form.get('headline')),
      tagline: optional(160).parse(form.get('tagline')),
      brandColor: z.string().regex(/^#[0-9a-f]{6}$/i, 'Cor inválida.').parse(form.get('brandColor')),
      addressLine: optional(200).parse(form.get('addressLine')),
    }
    const coverUrl = await saveImage(form.get('cover'))
    const logoUrl = await saveImage(form.get('logo'))
    await getDb()
      .update(stores)
      .set({
        ...data,
        ...(coverUrl ? { coverUrl } : form.get('cover-remove') && { coverUrl: null }),
        ...(logoUrl ? { logoUrl } : form.get('logo-remove') && { logoUrl: null }),
      })
     .where(eq(stores.id, store.id))
    return 'Site atualizado'
  })
}

export async function saveDelivery(form: FormData): Promise<ActionResult> {
  return asAdmin('delivery', async (store) => {
    const fulfillmentTypes = FULFILLMENT_TYPES.filter((t) => form.getAll('fulfillment').includes(t))
    const paymentMethods = PAYMENT_METHODS.filter((m) => form.getAll('payment').includes(m))
    if (fulfillmentTypes.length === 0) throw new DomainError('ENTREGA', 'Marque entrega, retirada ou as duas.')
    if (paymentMethods.length === 0) throw new DomainError('PAGAMENTO', 'Marque ao menos uma forma de pagamento.')
    const free = cents.parse(form.get('freeFrom'))
    await getDb()
      .update(stores)
      .set({
        fulfillmentTypes,
        paymentMethods,
        prepTime: optional(40).parse(form.get('prepTime')),
        deliveryFeeCents: cents.parse(form.get('fee')) ?? 0,
        minimumOrderCents: cents.parse(form.get('minimum')) ?? 0,
        freeDeliveryFromCents: free || null,
      })
      .where(eq(stores.id, store.id))
    return 'Entrega e pagamento salvos'
  })
}

export async function addRegion(form: FormData): Promise<ActionResult> {
  return asAdmin('delivery', async (store) => {
    const created = await getDb()
      .insert(deliveryRegions)
      .values({
        storeId: store.id,
        name: text(80, 'Informe o bairro.').parse(form.get('name')),
        city: text(80, 'Informe a cidade.').parse(form.get('city')),
        state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'UF inválida.').parse(form.get('state')),
        feeCents: cents.parse(form.get('fee')) ?? 0,
      })
      .onConflictDoNothing()
      .returning()
    if (created.length === 0) throw new DomainError('BAIRRO', 'Esse bairro já está na lista.')
    return 'Bairro adicionado'
  })
}

export async function removeRegion(id: string): Promise<ActionResult> {
  return asAdmin('delivery', async (store) => {
    await getDb()
      .delete(deliveryRegions)
      .where(and(eq(deliveryRegions.id, uuid.parse(id)), eq(deliveryRegions.storeId, store.id)))
    return 'Bairro removido'
  })
}

export async function saveHours(form: FormData): Promise<ActionResult> {
  return asAdmin('delivery', async (store) => {
    const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Preencha abertura e fechamento.')
    const week = Array.from({ length: 7 }, (_, day) => {
      if (form.get(`open-${day}`) !== 'on') return null
      const hours = {
        opensAt: time.parse(form.get(`from-${day}`)),
        closesAt: time.parse(form.get(`to-${day}`)),
      }
      if (hours.opensAt === hours.closesAt) {
        throw new DomainError('HORARIO', 'Abertura e fechamento não podem ser iguais.')
      }
      return hours
    })
    const rows = toIntervals(week)
    // Sem nenhum horário a loja fica sempre aberta; para fechar, use a chave "Recebendo pedidos".
    await getDb().transaction(async (tx) => {
      await tx.delete(businessHours).where(eq(businessHours.storeId, store.id))
      if (rows.length > 0) {
        await tx.insert(businessHours).values(rows.map((row) => ({ ...row, storeId: store.id })))
      }
    })
    return 'Horários salvos'
  })
}

const stateCode = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'UF inválida.')

export async function findCityPlaces(city: string, state: string): Promise<{ ok: true; map: CityMap } | { ok: false; error: string }> {
  let map: CityMap | null = null
  const result = await asAdmin('delivery', async (store) => {
    const found = await getCityMap(text(80, 'Informe a cidade.').parse(city), stateCode.parse(state))
    map = found
    // Quem já estava na lista sem posição ganha o ponto no mapa.
    const missing = await getDb()
      .select({ id: deliveryRegions.id, name: deliveryRegions.name })
      .from(deliveryRegions)
      .where(and(eq(deliveryRegions.storeId, store.id), eq(deliveryRegions.state, found.state), eq(deliveryRegions.city, found.city), isNull(deliveryRegions.latitude)))
    for (const { id, name } of missing) {
      const place = found.places.find((p) => slugify(p.name) === slugify(name))
      if (place?.latitude) {
        await getDb().update(deliveryRegions).set({ latitude: place.latitude, longitude: place.longitude }).where(eq(deliveryRegions.id, id))
      }
    }
  })
  if (!result.ok) return result
  return map ? { ok: true, map } : { ok: false, error: 'Nada encontrado.' }
}

const importSchema = z.object({
  city: z.string().trim().min(1).max(80),
  state: stateCode,
  wholeCityFeeCents: z.number().int().min(0).max(1_000_000).nullable(),
  places: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        feeCents: z.number().int().min(0).max(1_000_000),
        latitude: z.number().min(-90).max(90).nullable(),
        longitude: z.number().min(-180).max(180).nullable(),
      })
    )
    .max(1500),
})

export async function importRegions(input: z.input<typeof importSchema>): Promise<ActionResult> {
  return asAdmin('delivery', async (store) => {
    const { city, state, places, wholeCityFeeCents } = importSchema.parse(input)
    const rows = places.map((place) => ({ ...place, storeId: store.id, city, state, wholeCity: false }))
    if (wholeCityFeeCents !== null) {
      rows.push({
        name: 'Toda a cidade', feeCents: wholeCityFeeCents, latitude: null, longitude: null,
        storeId: store.id, city, state, wholeCity: true,
      })
    }
    if (rows.length === 0) throw new DomainError('BAIRRO', 'Marque ao menos um bairro.')
    const created = await getDb().insert(deliveryRegions).values(rows).onConflictDoNothing().returning({ id: deliveryRegions.id })
    return created.length === 1 ? '1 área adicionada' : `${created.length} áreas adicionadas`
  })
}

export async function saveRegionFees(form: FormData): Promise<ActionResult> {
  return asAdmin('delivery', async (store) => {
    await getDb().transaction(async (tx) => {
      for (const [field, value] of form.entries()) {
        if (!field.startsWith('fee-')) continue
        await tx
          .update(deliveryRegions)
          .set({ feeCents: cents.parse(value) ?? 0 })
          .where(and(eq(deliveryRegions.id, uuid.parse(field.slice(4))), eq(deliveryRegions.storeId, store.id)))
      }
    })
    return 'Taxas salvas'
  })
}

export async function removeAllRegions(): Promise<ActionResult> {
  return asAdmin('delivery', async (store) => {
    await getDb().delete(deliveryRegions).where(eq(deliveryRegions.storeId, store.id))
    return 'Áreas removidas'
  })
}

export async function takeDeliveries(ids: string[], confirmed = false): Promise<RoadResult> {
  let busy: number[] = []
  const result = await asAdmin('deliveries', async (store, user) => {
    const wanted = z.array(uuid).min(1, 'Marque ao menos um pedido.').max(25, 'São no máximo 25 por saída.').parse(ids)
    if (confirmed !== true) busy = await ordersOnRoad(getDb(), store.id, user.id, wanted)
    if (busy.length > 0) return
    const { taken, failed } = await claimDeliveries(getDb(), store.id, user.id, wanted)
    if (taken === 0) throw new DomainError('ENTREGA', failed[0])
    return failed.length > 0 ? `Você saiu com ${taken}. ${failed.length} já não estava disponível.` : undefined
  })
  return result.ok && busy.length > 0 ? { ok: false, error: 'Confirme para adicionar.', busy } : result
}

type RouteResult = ({ ok: true } & Awaited<ReturnType<typeof planCourierRoute>>) | { ok: false; error: string }

/** A posição do entregador só serve para este cálculo; não é gravada. */
export async function planMyRoute(origin: { latitude: number; longitude: number } | null): Promise<RouteResult> {
  let route: Awaited<ReturnType<typeof planCourierRoute>> | undefined
  const result = await asAdmin('deliveries', async (store, user) => {
    const point = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).nullable().parse(origin)
    route = await planCourierRoute(getDb(), store, user.id, point)
  })
  if (!result.ok) return result
  return route ? { ok: true, ...route } : { ok: false, error: 'Não foi possível montar a rota.' }
}

export async function completeDelivery(orderId: string): Promise<ActionResult> {
  return asAdmin('deliveries', (store, user) => finishDelivery(getDb(), store.id, user.id, uuid.parse(orderId)))
}

export async function saveTeamUser(id: string | null, form: FormData): Promise<ActionResult> {
  return asAdmin('master', async (store, user) => {
    const password = String(form.get('password') ?? '')
    await saveUser(getDb(), store.id, user.id, id && uuid.parse(id), {
      name: text(80, 'Informe o nome.').parse(form.get('name')),
      email: z.string().trim().toLowerCase().max(200).pipe(z.email('E-mail inválido.')).parse(form.get('email')),
      role: z.enum(ROLES, 'Escolha uma função.').parse(form.get('role')),
      permissions: PERMISSIONS.filter((p) => form.getAll('permission').includes(p)),
      active: !id || form.get('active') === 'on',
      password: password ? z.string().min(8, 'A senha precisa de pelo menos 8 caracteres.').max(200).parse(password) : null,
    })
    return id ? 'Usuário salvo' : 'Usuário criado'
  })
}

export async function removeTeamUser(id: string): Promise<ActionResult> {
  return asAdmin('master', async (store, user) => {
    await deleteUser(getDb(), store.id, user.id, uuid.parse(id))
    return 'Usuário excluído'
  })
}

export type WhatsappView = { ok: true; online: boolean; phone: string | null; qr: string | null } | { ok: false; error: string }

/** Com `connect`, cria a conexão da loja se preciso e devolve o QR atual, que muda a cada poucos segundos. */
export async function checkWhatsapp(connect: boolean): Promise<WhatsappView> {
  let view: WhatsappView | null = null
  const result = await asAdmin('whatsapp', async (store) => {
    try {
      const { state, online, phone } = await syncWhatsapp(store)
      const qr = connect && !online ? await getQrCode(store.id, state) : null
      view = { ok: true, online, phone, qr }
    } catch (error) {
      console.error('falha na Evolution', error)
      throw new DomainError('WHATSAPP', 'O serviço de WhatsApp não respondeu. Tente de novo em instantes.')
    }
  })
  return result.ok ? (view ?? { ok: false, error: 'Sem resposta.' }) : result
}

export async function disconnectWhatsapp(): Promise<ActionResult> {
  return asAdmin('whatsapp', async (store) => {
    try {
      await disconnect(store.id)
    } catch (error) {
      console.error('falha na Evolution', error)
      throw new DomainError('WHATSAPP', 'Não consegui desconectar agora. Tente de novo.')
    }
    await getDb().update(stores).set({ whatsappOnline: false }).where(eq(stores.id, store.id))
    return 'WhatsApp desconectado'
  })
}

export async function savePromotionForm(id: string | null, form: FormData): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    const date = z.iso.date('Informe a data.')
    const kind = z.enum(PROMOTION_KINDS).parse(form.get('kind'))
    const endsOn = String(form.get('endsOn') ?? '')
    await savePromotion(getDb(), store, id && uuid.parse(id), {
      name: text(60, 'Dê um nome para a promoção.').parse(form.get('name')),
      scope: z.enum(PROMOTION_SCOPES).parse(form.get('scope')),
      kind,
      value: kind === 'PERCENT' ? z.coerce.number('Informe o desconto.').int('Use um número inteiro.').parse(form.get('percent')) : (cents.parse(form.get('amount')) ?? 0),
      startsOn: date.parse(form.get('startsOn')),
      endsOn: endsOn ? date.parse(endsOn) : null,
      targetIds: z.array(uuid).max(2000).parse(form.getAll('target')),
    })
    return id ? 'Promoção salva' : 'Promoção criada'
  })
}

const optionGroupSchema = z.object({
  name: text(60, 'Dê um nome para o grupo.'),
  min: z.number('Informe o mínimo.').int('Use números inteiros.').min(0).max(20, 'O mínimo vai até 20.'),
  max: z.number('Informe o máximo.').int('Use números inteiros.').min(1, 'O máximo precisa ser ao menos 1.').max(20, 'O máximo vai até 20.'),
  productIds: z.array(uuid).max(2000),
  options: z
    .array(z.object({ id: uuid.nullable(), name: text(60, 'Dê um nome para cada opção.'), priceCents: z.number().int().min(0).max(10_000_000, 'Valor alto demais.'), active: z.boolean() }))
    .max(60, 'São no máximo 60 opções por grupo.'),
})

export async function saveOptionGroupForm(id: string | null, input: OptionGroupInput): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    await saveOptionGroup(getDb(), store.id, id && uuid.parse(id), optionGroupSchema.parse(input))
    return id ? 'Grupo salvo' : 'Grupo criado'
  })
}

export async function removeOptionGroup(id: string): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    await getDb().delete(optionGroups).where(and(eq(optionGroups.id, uuid.parse(id)), eq(optionGroups.storeId, store.id)))
    return 'Grupo excluído'
  })
}

export async function setPromotionActive(id: string, active: boolean): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    await getDb().update(promotions).set({ active: active === true }).where(and(eq(promotions.id, uuid.parse(id)), eq(promotions.storeId, store.id)))
  })
}

export async function removePromotion(id: string): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    await getDb().delete(promotions).where(and(eq(promotions.id, uuid.parse(id)), eq(promotions.storeId, store.id)))
    return 'Promoção excluída'
  })
}

export async function loadOrderDetails(id: string): Promise<{ ok: true; details: OrderDetails } | { ok: false; error: string }> {
  const session = await getSession()
  if (!session || !can(session.user, 'orders')) return { ok: false, error: 'Seu usuário não tem acesso a isso.' }
  const parsed = uuid.safeParse(id)
  const details = parsed.success ? await getOrderDetails(session.store.id, parsed.data) : null
  return details ? { ok: true, details } : { ok: false, error: 'Pedido não encontrado.' }
}

const entrySchema = z
  .array(z.object({ productId: uuid, quantity: z.number().int('Use quantidades inteiras.').min(1, 'Informe a quantidade de cada produto.').max(MAX_STOCK) }))
  .max(500)

export async function addStockEntry(entries: z.input<typeof entrySchema>): Promise<ActionResult> {
  return asAdmin('catalog', async (store) => {
    const count = await addStock(getDb(), store.id, entrySchema.parse(entries))
    return count === 1 ? 'Estoque atualizado em 1 produto' : `Estoque atualizado em ${count} produtos`
  })
}
