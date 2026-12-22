'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { ZodError } from 'zod'
import { getDb } from '@/db'
import { customers, stores } from '@/db/schema'
import { addressSchema, type CheckoutInput } from '@/domain/checkout'
import { DomainError } from '@/domain/errors'
import { endCustomerSession, getCustomer, setCustomerCookie } from '@/server/customer'
import { requestCode, verifyCode, type RequestCodeResult } from '@/server/customer-login'
import { sendText } from '@/server/evolution'
import { createOrder } from '@/server/orders'
import { getStore } from '@/server/storefront'
import { syncWhatsapp } from '@/server/whatsapp'

export type PlaceOrderResult =
  | { ok: true; code: string; number: number }
  | { ok: false; error: string; code?: string }

/** Pública por natureza. Todos os valores são refeitos no servidor. */
export async function placeOrder(slug: string, input: CheckoutInput): Promise<PlaceOrderResult> {
  try {
    const store = await getStore(String(slug))
    if (!store) return { ok: false, error: 'Loja não encontrada.' }
    const customer = await getCustomer(store.id)
    // Quem entrou pede sempre com o número confirmado.
    const order = await createOrder(
      getDb(),
      store.id,
      customer ? { ...input, customerPhone: customer.phone } : input,
      customer?.id
    )
    // O primeiro pedido completa o cadastro; os seguintes o mantêm em dia.
    if (customer) {
      await getDb()
        .update(customers)
        .set({ name: order.customerName, ...(order.address && { address: order.address }) })
        .where(eq(customers.id, customer.id))
    }
    return { ok: true, code: order.trackingCode, number: order.number }
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message, code: error.code }
    if (error instanceof ZodError) {
      return { ok: false, error: error.issues[0]?.message ?? 'Confira os dados do pedido.' }
    }
    console.error('falha ao criar pedido', error)
    return { ok: false, error: 'Não foi possível enviar o pedido. Tente de novo.' }
  }
}

/** O último endereço da lista é o que o nosso proxy viu; os anteriores o visitante pode inventar. */
async function clientIp() {
  return (await headers()).get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'desconhecido'
}

export async function sendLoginCode(slug: string, phone: string): Promise<RequestCodeResult> {
  const store = await getStore(String(slug))
  if (!store?.whatsappOnline) return { ok: false, error: 'O acesso por WhatsApp está fora do ar. Você pode pedir sem entrar.' }
  try {
    return await requestCode(getDb(), store, { phone: String(phone), ip: await clientIp() }, (to, text) =>
      sendText(store.id, to, text)
    )
  } catch (error) {
    console.error('falha ao enviar código', error)
    // Se o número caiu, a loja para de oferecer o acesso.
    const online = await syncWhatsapp(store).then((s) => s.online, () => null)
    if (online === null) {
      await getDb().update(stores).set({ whatsappOnline: false }).where(eq(stores.id, store.id))
    }
    return online
      ? { ok: false, error: 'Não consegui enviar o código. Tente de novo em um minuto.' }
      : { ok: false, error: 'O WhatsApp da loja está fora do ar. Você pode pedir sem entrar.' }
  }
}

export async function confirmLoginCode(
  slug: string,
  phone: string,
  code: string
): Promise<RequestCodeResult> {
  const store = await getStore(String(slug))
  if (!store) return { ok: false, error: 'Loja não encontrada.' }
  const result = await verifyCode(getDb(), store.id, String(phone), String(code).trim())
  if (!result.ok) return result
  await setCustomerCookie(result.token, result.expiresAt)
  return { ok: true }
}

export async function saveCustomerProfile(slug: string, form: FormData): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const store = await getStore(String(slug))
  const customer = store && (await getCustomer(store.id))
  if (!customer) return { ok: false, error: 'Sua sessão terminou. Entre de novo.' }
  const field = (name: string) => String(form.get(name) ?? '').trim()
  const name = field('name')
  if (name.length < 3 || name.length > 160) return { ok: false, error: 'Informe seu nome.' }
  // Endereço é opcional, mas se começou a preencher precisa estar completo.
  const filled = ['zipCode', 'street', 'number', 'district', 'city'].some(field)
  const address = addressSchema.safeParse({
    zipCode: field('zipCode'), street: field('street'), number: field('number'), district: field('district'),
    city: field('city'), state: field('state'), complement: field('complement') || null, reference: field('reference') || null,
  })
  if (filled && !address.success) return { ok: false, error: 'Complete o endereço: CEP, rua, número, bairro, cidade e UF.' }
  await getDb().update(customers).set({ name, address: filled ? address.data : null }).where(eq(customers.id, customer.id))
  revalidatePath('/', 'layout')
  return { ok: true, message: 'Cadastro salvo' }
}

export async function leaveCustomer() {
  await endCustomerSession()
}
