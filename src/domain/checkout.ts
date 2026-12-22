import { z } from 'zod'
import {
  brazilianStateSchema,
  hasMinimumLetters,
  isValidBrazilianPhone,
  isValidCep,
  normalizeBrazilianPhone,
  normalizeCep,
} from './input'
import { FULFILLMENT_TYPES, PAYMENT_METHODS } from './order'

const text = (min: number, max: number) => z.string().trim().min(min).max(max)

export const addressSchema = z.object({
  zipCode: z.string().refine(isValidCep, 'CEP inválido').transform(normalizeCep),
  street: text(2, 200),
  number: text(1, 20),
  district: text(2, 120),
  city: text(2, 120),
  state: brazilianStateSchema,
  complement: z.string().trim().max(120).nullable().default(null),
  reference: z.string().trim().max(200).nullable().default(null),
})
export type Address = z.infer<typeof addressSchema>

/** O cliente nunca envia preço nem taxa: o servidor calcula os dois. */
export const checkoutSchema = z
  .object({
    /** Gerada no navegador; duplo clique ou retry devolvem o mesmo pedido. */
    idempotencyKey: z.uuid(),
    customerName: text(3, 160).refine((v) => hasMinimumLetters(v), 'informe seu nome'),
    customerPhone: z
      .string()
      .refine(isValidBrazilianPhone, 'telefone com DDD inválido')
      .transform(normalizeBrazilianPhone),
    fulfillmentType: z.enum(FULFILLMENT_TYPES),
    address: addressSchema.nullable().default(null),
    paymentMethod: z.enum(PAYMENT_METHODS),
    changeForCents: z.number().int().nonnegative().nullable().default(null),
    /** Total mostrado ao cliente; se o servidor chegar a outro, o pedido não é criado. */
    expectedTotalCents: z.number().int().nonnegative().nullable().default(null),
    notes: z.string().trim().max(500).nullable().default(null),
    items: z
      .array(
        z.object({
          productId: z.uuid(),
          quantity: z.number().int().min(1).max(99),
          notes: z.string().trim().max(300).nullable().default(null),
          optionIds: z.array(z.uuid()).max(100).default([]),
        })
      )
      .min(1)
      .max(100),
  })
  .refine((v) => v.fulfillmentType !== 'DELIVERY' || v.address !== null, {
    path: ['address'],
    error: 'endereço é obrigatório para entrega',
  })
  .refine((v) => v.paymentMethod === 'CASH' || v.changeForCents === null, {
    path: ['changeForCents'],
    error: 'troco só se aplica a dinheiro',
  })
export type CheckoutInput = z.input<typeof checkoutSchema>
