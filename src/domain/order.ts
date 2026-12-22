/** Pedido: entrega e pagamento são dimensões separadas, cada uma com sua máquina de estados. */
export const PAYMENT_METHODS = ['CASH', 'PIX', 'DEBIT_CARD', 'CREDIT_CARD'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Dinheiro',
  PIX: 'PIX',
  DEBIT_CARD: 'Cartão de débito',
  CREDIT_CARD: 'Cartão de crédito',
}

export const FULFILLMENT_TYPES = ['DELIVERY', 'PICKUP'] as const
export type FulfillmentType = (typeof FULFILLMENT_TYPES)[number]

export const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Aguardando confirmação',
  CONFIRMED: 'Confirmado',
  PREPARING: 'Em preparo',
  READY: 'Pronto',
  OUT_FOR_DELIVERY: 'Saiu para entrega',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
  REJECTED: 'Recusado',
}

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
  REJECTED: [],
}

/** Próximos status possíveis. Retirada nunca passa por "saiu para entrega". */
export function nextOrderStatuses(from: OrderStatus, fulfillment: FulfillmentType): OrderStatus[] {
  return TRANSITIONS[from].filter((to) => {
    if (to === 'OUT_FOR_DELIVERY') return fulfillment === 'DELIVERY'
    if (from === 'READY' && to === 'DELIVERED') return fulfillment === 'PICKUP'
    return true
  })
}

/** Etapas a percorrer para avançar até `to`, ou null se não dá (voltar, pular entrega na retirada). */
export function forwardPath(
  from: OrderStatus,
  to: OrderStatus,
  fulfillment: FulfillmentType
): OrderStatus[] | null {
  const path: OrderStatus[] = []
  for (let status = from; status !== to; ) {
    const next = nextOrderStatuses(status, fulfillment).find((s) => s !== 'CANCELLED' && s !== 'REJECTED')
    if (!next) return null
    path.push(next)
    status = next
  }
  return path.length > 0 ? path : null
}

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
  fulfillment: FulfillmentType
): boolean {
  return nextOrderStatuses(from, fulfillment).includes(to)
}

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELLED'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]
const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  PENDING: ['PAID', 'FAILED', 'CANCELLED'],
  FAILED: ['PENDING', 'PAID', 'CANCELLED'],
  PAID: ['REFUNDED'],
  REFUNDED: [],
  CANCELLED: [],
}
export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to)
}
