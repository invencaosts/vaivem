/**
 * Várias lojas no mesmo banco. Toda tabela da loja tem `loja_id`, e as chaves
 * compostas impedem que um registro aponte para dados de outra loja.
 * Dinheiro é sempre inteiro em centavos; datas são sempre timestamptz.
 */
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { ROLES, type Permission } from '../domain/access'
import type { ChosenOption } from '../domain/options'
import type { Address } from '../domain/checkout'
import { PROMOTION_KINDS, PROMOTION_SCOPES } from '../domain/promotions'
import type { CityMap } from '../domain/places'
import {
  FULFILLMENT_TYPES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type FulfillmentType,
  type PaymentMethod,
} from '../domain/order'

export const userRole = pgEnum('papel_usuario', ROLES)
export const promotionScope = pgEnum('alcance_promocao', PROMOTION_SCOPES)
export const promotionKind = pgEnum('tipo_promocao', PROMOTION_KINDS)
export const orderStatus = pgEnum('status_pedido', ORDER_STATUSES)
export const paymentStatus = pgEnum('status_pagamento', PAYMENT_STATUSES)
export const paymentMethod = pgEnum('metodo_pagamento', PAYMENT_METHODS)
export const fulfillmentType = pgEnum('tipo_entrega', FULFILLMENT_TYPES)

const id = () => uuid('id').primaryKey().defaultRandom()
const instant = (name: string) => timestamp(name, { withTimezone: true })
const createdAt = () => instant('criado_em').notNull().defaultNow()
const updatedAt = () =>
  instant('atualizado_em')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())

export const stores = pgTable(
  'lojas',
  {
    id: id(),
    /** Subdomínio da loja. */
    slug: text('slug').notNull().unique(),
    name: text('nome').notNull(),
    active: boolean('ativo').notNull().default(true),
    brandColor: text('cor_marca').notNull().default('#0f7a45'),
    coverUrl: text('url_capa'),
    headline: text('chamada'),
    tagline: text('subtitulo'),
    prepTime: text('prazo_entrega'),
    /** Último número de pedido usado; incrementado na transação do checkout. */
    lastOrderNumber: integer('ultimo_pedido').notNull().default(0),
    phone: text('telefone'),
    logoUrl: text('url_logo'),
    addressLine: text('linha_endereco'),
    timeZone: text('fuso_horario').notNull().default('America/Maceio'),
    acceptingOrders: boolean('aceitando_pedidos').notNull().default(true),
    minimumOrderCents: integer('pedido_minimo_centavos').notNull().default(0),
    deliveryFeeCents: integer('taxa_entrega_centavos').notNull().default(0),
    freeDeliveryFromCents: integer('entrega_gratis_a_partir_centavos'),
    fulfillmentTypes: jsonb('tipos_entrega')
      .$type<FulfillmentType[]>()
      .notNull()
      .default(['DELIVERY', 'PICKUP']),
    paymentMethods: jsonb('metodos_pagamento')
      .$type<PaymentMethod[]>()
      .notNull()
      .default(['PIX', 'CASH']),
    /** Número conectado à Evolution; `whatsappSince` é quando ele entrou, para o limite de número novo. */
    whatsappPhone: text('whatsapp_numero'),
    whatsappSince: instant('whatsapp_desde'),
    whatsappOnline: boolean('whatsapp_conectado').notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('loja_slug_valido', sql`${t.slug} ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'`),
    check('loja_cor_valida', sql`${t.brandColor} ~ '^#[0-9a-fA-F]{6}$'`),
    check('loja_valores_positivos', sql`${t.minimumOrderCents} >= 0 and ${t.deliveryFeeCents} >= 0`),
  ]
)

const storeId = () =>
  uuid('loja_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' })

/** Quem administra a loja. O mesmo e-mail pode existir em lojas diferentes. */
export const users = pgTable(
  'usuarios',
  {
    id: id(),
    storeId: storeId(),
    name: text('nome').notNull(),
    email: text('email').notNull(),
    role: userRole('papel').notNull(),
    permissions: jsonb('permissoes').$type<Permission[]>().notNull().default([]),
    active: boolean('ativo').notNull().default(true),
    passwordHash: text('senha_hash').notNull(),
    failedLogins: integer('tentativas_falhas').notNull().default(0),
    lockedUntil: instant('bloqueado_ate'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('usuario_email').on(t.storeId, t.email),
    check('usuario_tem_acesso', sql`${t.role} = 'MASTER' or jsonb_array_length(${t.permissions}) > 0`),
    check('usuario_email_minusculo', sql`${t.email} = lower(${t.email})`),
  ]
)

/** Só o hash do token fica no banco: vazar a tabela não dá acesso ao painel. */
export const sessions = pgTable(
  'sessoes',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('usuario_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: instant('expira_em').notNull(),
  },
  (t) => [index('sessoes_usuario').on(t.userId)]
)

export const businessHours = pgTable(
  'horarios_funcionamento',
  {
    id: id(),
    storeId: storeId(),
    weekday: smallint('dia_semana').notNull(),
    opensAt: time('abre_em').notNull(),
    closesAt: time('fecha_em').notNull(),
  },
  (t) => [
    index('horarios_loja').on(t.storeId),
    check('horario_dia_valido', sql`${t.weekday} between 0 and 6`),
    check('horario_ordem_valida', sql`${t.closesAt} > ${t.opensAt}`),
  ]
)

export const deliveryRegions = pgTable(
  'regioes_entrega',
  {
    id: id(),
    storeId: storeId(),
    name: text('nome').notNull(),
    city: text('cidade').notNull(),
    state: text('estado').notNull(),
    feeCents: integer('taxa_centavos').notNull(),
    /** Vale para qualquer bairro da cidade que não tenha taxa própria. */
    wholeCity: boolean('cidade_toda').notNull().default(false),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    active: boolean('ativo').notNull().default(true),
  },
  (t) => [
    uniqueIndex('regiao_unica').on(t.storeId, sql`lower(${t.name})`, sql`lower(${t.city})`, t.state),
    check('regiao_taxa_positiva', sql`${t.feeCents} >= 0`),
  ]
)

/** Bairros já consultados no mapa público, para não repetir a busca a cada clique. */
export const cityMaps = pgTable('mapas_cidades', {
  /** "lagarto-se" */
  key: text('chave').primaryKey(),
  data: jsonb('dados').$type<CityMap>().notNull(),
  fetchedAt: instant('consultado_em').notNull().defaultNow(),
})

export const categories = pgTable(
  'categorias',
  {
    id: id(),
    storeId: storeId(),
    name: text('nome').notNull(),
    slug: text('slug').notNull(),
    position: integer('posicao').notNull().default(0),
    active: boolean('ativo').notNull().default(true),
  },
  (t) => [
    unique('categoria_slug').on(t.storeId, t.slug),
    unique('categoria_loja').on(t.id, t.storeId),
  ]
)

export const products = pgTable(
  'produtos',
  {
    id: id(),
    storeId: storeId(),
    categoryId: uuid('categoria_id').notNull(),
    name: text('nome').notNull(),
    slug: text('slug').notNull(),
    description: text('descricao'),
    imageUrl: text('url_imagem'),
    priceCents: integer('preco_centavos').notNull(),
    /** null = não controla estoque. */
    stock: integer('estoque'),
    active: boolean('ativo').notNull().default(true),
    position: integer('posicao').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('produto_slug').on(t.storeId, t.slug),
    unique('produto_loja').on(t.id, t.storeId),
    index('produtos_categoria').on(t.categoryId),
    foreignKey({
      name: 'produto_categoria_da_loja',
      columns: [t.categoryId, t.storeId],
      foreignColumns: [categories.id, categories.storeId],
    }),
    check('produto_preco_positivo', sql`${t.priceCents} >= 0`),
    check('produto_estoque_positivo', sql`${t.stock} is null or ${t.stock} >= 0`),
  ]
)

/** Grupo de adicionais, como "Ponto da carne". Um grupo pode aparecer em vários produtos. */
export const optionGroups = pgTable(
  'grupos_adicionais',
  {
    id: id(),
    storeId: storeId(),
    name: text('nome').notNull(),
    /** 0 = opcional. */
    min: integer('minimo').notNull().default(0),
    max: integer('maximo').notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    unique('grupo_adicional_loja').on(t.id, t.storeId),
    check('grupo_adicional_limites', sql`${t.min} >= 0 and ${t.max} >= 1 and ${t.max} >= ${t.min}`),
  ]
)

export const options = pgTable(
  'adicionais',
  {
    id: id(),
    storeId: storeId(),
    groupId: uuid('grupo_id').notNull(),
    name: text('nome').notNull(),
    priceCents: integer('preco_centavos').notNull().default(0),
    active: boolean('ativo').notNull().default(true),
    position: integer('posicao').notNull().default(0),
  },
  (t) => [
    index('adicionais_grupo').on(t.groupId),
    foreignKey({ name: 'adicional_grupo_da_loja', columns: [t.groupId, t.storeId], foreignColumns: [optionGroups.id, optionGroups.storeId] }).onDelete('cascade'),
    check('adicional_preco_positivo', sql`${t.priceCents} >= 0`),
  ]
)

export const productOptionGroups = pgTable(
  'produtos_grupos_adicionais',
  {
    id: id(),
    storeId: storeId(),
    productId: uuid('produto_id').notNull(),
    groupId: uuid('grupo_id').notNull(),
  },
  (t) => [
    unique('produto_grupo_adicional').on(t.productId, t.groupId),
    foreignKey({ name: 'vinculo_produto_da_loja', columns: [t.productId, t.storeId], foreignColumns: [products.id, products.storeId] }).onDelete('cascade'),
    foreignKey({ name: 'vinculo_grupo_da_loja', columns: [t.groupId, t.storeId], foreignColumns: [optionGroups.id, optionGroups.storeId] }).onDelete('cascade'),
  ]
)

export const promotions = pgTable(
  'promocoes',
  {
    id: id(),
    storeId: storeId(),
    name: text('nome').notNull(),
    scope: promotionScope('alcance').notNull(),
    kind: promotionKind('tipo').notNull(),
    /** Percentual ou centavos, conforme o tipo. */
    value: integer('valor').notNull(),
    startsAt: instant('inicia_em').notNull(),
    /** null = sem data para acabar. */
    endsAt: instant('termina_em'),
    active: boolean('ativo').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique('promocao_loja').on(t.id, t.storeId),
    index('promocoes_loja').on(t.storeId, t.active),
    check('promocao_periodo_valido', sql`${t.endsAt} is null or ${t.endsAt} > ${t.startsAt}`),
    check('promocao_valor_valido', sql`${t.value} > 0 and (${t.kind} <> 'PERCENT' or ${t.value} < 100)`),
  ]
)

/** Produtos ou categorias de cada promoção; a de loja toda não tem linhas aqui. */
export const promotionTargets = pgTable(
  'promocoes_alvos',
  {
    id: id(),
    storeId: storeId(),
    promotionId: uuid('promocao_id').notNull(),
    productId: uuid('produto_id'),
    categoryId: uuid('categoria_id'),
  },
  (t) => [
    unique('promocao_alvo_produto').on(t.promotionId, t.productId),
    unique('promocao_alvo_categoria').on(t.promotionId, t.categoryId),
    check('promocao_alvo_unico', sql`num_nonnulls(${t.productId}, ${t.categoryId}) = 1`),
    foreignKey({ name: 'alvo_promocao_da_loja', columns: [t.promotionId, t.storeId], foreignColumns: [promotions.id, promotions.storeId] }).onDelete('cascade'),
    foreignKey({ name: 'alvo_produto_da_loja', columns: [t.productId, t.storeId], foreignColumns: [products.id, products.storeId] }).onDelete('cascade'),
    foreignKey({ name: 'alvo_categoria_da_loja', columns: [t.categoryId, t.storeId], foreignColumns: [categories.id, categories.storeId] }).onDelete('cascade'),
  ]
)

/** Cliente da loja, identificado pelo WhatsApp confirmado por código. */
export const customers = pgTable(
  'clientes',
  {
    id: id(),
    storeId: storeId(),
    phone: text('telefone').notNull(),
    name: text('nome'),
    address: jsonb('endereco').$type<Address>(),
    createdAt: createdAt(),
  },
  (t) => [unique('cliente_telefone').on(t.storeId, t.phone)]
)

export const customerSessions = pgTable(
  'sessoes_clientes',
  {
    tokenHash: text('token_hash').primaryKey(),
    customerId: uuid('cliente_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    expiresAt: instant('expira_em').notNull(),
  },
  (t) => [index('sessoes_clientes_cliente').on(t.customerId)]
)

/** Cada envio de código. Também é o histórico que alimenta os limites contra spam. */
export const phoneCodes = pgTable(
  'codigos_acesso',
  {
    id: id(),
    storeId: storeId(),
    phone: text('telefone').notNull(),
    ipHash: text('ip_hash').notNull(),
    codeHash: text('codigo_hash').notNull(),
    attempts: integer('tentativas').notNull().default(0),
    expiresAt: instant('expira_em').notNull(),
    usedAt: instant('usado_em'),
    createdAt: createdAt(),
  },
  (t) => [
    index('codigos_loja_data').on(t.storeId, t.createdAt),
    index('codigos_ip_data').on(t.ipHash, t.createdAt),
  ]
)

/** `exact` falso: o mapa só tinha a rua ou o bairro. */
export interface OrderLocation { latitude: number; longitude: number; exact: boolean }

export const orders = pgTable(
  'pedidos',
  {
    id: id(),
    storeId: storeId(),
    number: integer('numero').notNull(),
    /** Token público, não sequencial, para acompanhar sem login. */
    trackingCode: text('codigo_rastreio').notNull().unique(),
    idempotencyKey: uuid('chave_idempotencia').notNull(),
    status: orderStatus('status').notNull().default('PENDING'),
    paymentStatus: paymentStatus('status_pagamento').notNull().default('PENDING'),
    paymentMethod: paymentMethod('metodo_pagamento').notNull(),
    fulfillmentType: fulfillmentType('tipo_entrega').notNull(),
    customerName: text('nome_cliente').notNull(),
    customerPhone: text('telefone_cliente').notNull(),
    address: jsonb('endereco').$type<Address>(),
    regionName: text('nome_regiao'),
    customerId: uuid('cliente_id').references(() => customers.id, { onDelete: 'set null' }),
    courierId: uuid('entregador_id').references(() => users.id, { onDelete: 'set null' }),
    /** Posição do endereço no mapa, buscada quando o entregador monta a rota. */
    location: jsonb('localizacao').$type<OrderLocation>(),
    /** Lugar na rota do entregador, a partir de 1. */
    routePosition: integer('posicao_rota'),
    routeEta: timestamp('previsao_chegada', { withTimezone: true }),
    notes: text('observacoes'),
    subtotalCents: integer('subtotal_centavos').notNull(),
    discountCents: integer('desconto_centavos').notNull(),
    deliveryFeeCents: integer('taxa_entrega_centavos').notNull(),
    totalCents: integer('total_centavos').notNull(),
    changeForCents: integer('troco_para_centavos'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('pedido_numero').on(t.storeId, t.number),
    unique('pedido_idempotencia').on(t.storeId, t.idempotencyKey),
    unique('pedido_loja').on(t.id, t.storeId),
    index('pedidos_status_data').on(t.storeId, t.status, t.createdAt),
    index('pedidos_cliente').on(t.customerId, t.createdAt),
    index('pedidos_telefone').on(t.storeId, t.customerPhone),
    check(
      'pedido_total_confere',
      sql`${t.totalCents} = ${t.subtotalCents} - ${t.discountCents} + ${t.deliveryFeeCents}`
    ),
  ]
)

/** Nome e preço são copiados: editar o cardápio não altera pedidos antigos. */
export const orderItems = pgTable(
  'itens_pedido',
  {
    id: id(),
    storeId: storeId(),
    orderId: uuid('pedido_id').notNull(),
    productId: uuid('produto_id').notNull(),
    productName: text('nome_produto').notNull(),
    quantity: integer('quantidade').notNull(),
    /** Já com os adicionais somados. */
    unitPriceCents: integer('preco_unitario_centavos').notNull(),
    options: jsonb('adicionais').$type<ChosenOption[]>().notNull().default([]),
    totalCents: integer('total_centavos').notNull(),
    /** O item baixou estoque? Só esses voltam ao cancelar. */
    stockTaken: boolean('baixou_estoque').notNull().default(false),
    notes: text('observacoes'),
  },
  (t) => [
    index('itens_pedido_pedido').on(t.orderId),
    foreignKey({
      name: 'item_pedido_da_loja',
      columns: [t.orderId, t.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete('cascade'),
    // Produto vendido não é apagado, só desativado: o histórico depende dele.
    foreignKey({
      name: 'item_produto_da_loja',
      columns: [t.productId, t.storeId],
      foreignColumns: [products.id, products.storeId],
    }),
    check('item_quantidade_positiva', sql`${t.quantity} > 0`),
  ]
)

export const orderHistory = pgTable(
  'historico_pedido',
  {
    id: id(),
    storeId: storeId(),
    orderId: uuid('pedido_id').notNull(),
    from: orderStatus('de'),
    to: orderStatus('para').notNull(),
    reason: text('motivo'),
    at: createdAt(),
  },
  (t) => [
    index('historico_pedido_pedido').on(t.orderId),
    foreignKey({
      name: 'historico_pedido_da_loja',
      columns: [t.orderId, t.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete('cascade'),
  ]
)
