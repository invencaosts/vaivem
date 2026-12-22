'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition, type ComponentProps } from 'react'
import { ArrowLeft } from 'lucide-react'
import { placeOrder } from '@/app/s/[slug]/actions'
import { SearchSelect } from '@/components/search-select'
import { Input } from '@/components/ui/input'
import { addressSchema, checkoutSchema, type Address, type CheckoutInput } from '@/domain/checkout'
import { resolveDeliveryFee, type DeliveryRegion } from '@/domain/delivery'
import { DomainError } from '@/domain/errors'
import { optionsText, resolveOptions, unitPrice } from '@/domain/options'
import { STATE_OPTIONS } from '@/domain/states'
import { formatBRLInput, formatBrazilianPhoneInput, formatCepInput } from '@/domain/input'
import { formatBRL, parseBRLInput } from '@/domain/money'
import { PAYMENT_METHOD_LABELS, type FulfillmentType, type PaymentMethod } from '@/domain/order'
import { useCart, useRecentOrders } from '@/lib/cart'
import { searchCep } from '@/lib/cep'
import { cn } from '@/lib/utils'
import type { MenuProduct } from '@/server/storefront'
import { GoalBar } from './goal-bar'
import { ProductImage } from './product-image'
import { Quantity } from './quantity'

interface Props {
  products: MenuProduct[]
  regions: DeliveryRegion[]
  open: boolean
  canLogin: boolean
  customer: { phone: string; name: string | null; address: Address | null } | null
  store: {
    slug: string
    prepTime: string | null
    addressLine: string | null
    minimumOrderCents: number
    deliveryFeeCents: number
    freeDeliveryFromCents: number | null
    fulfillmentTypes: FulfillmentType[]
    paymentMethods: PaymentMethod[]
  }
}

const EMPTY_ADDRESS = {
  zipCode: '', street: '', number: '', district: '', city: '', state: '', complement: '', reference: '',
}

const fromAddress = (address: Address) => ({
  ...address,
  zipCode: formatCepInput(address.zipCode),
  complement: address.complement ?? '',
  reference: address.reference ?? '',
})

export function Checkout({ products, regions, open, canLogin, customer, store }: Props) {
  const router = useRouter()
  const cart = useCart(store.slug)
  const recent = useRecentOrders(store.slug)
  const [pending, startTransition] = useTransition()
  const attempt = useRef<{ key: string; fingerprint: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [name, setName] = useState(customer?.name ?? '')
  const [typedPhone, setPhone] = useState('')
  const phone = customer ? formatBrazilianPhoneInput(customer.phone) : typedPhone
  const [fulfillment, setFulfillment] = useState<FulfillmentType>(store.fulfillmentTypes[0] ?? 'DELIVERY')
  const [address, setAddress] = useState(customer?.address ? fromAddress(customer.address) : EMPTY_ADDRESS)
  const [payment, setPayment] = useState<PaymentMethod | null>(store.paymentMethods[0] ?? null)
  const [change, setChange] = useState('')
  const [notes, setNotes] = useState('')

  const rows = cart.items.flatMap((item, index) => {
    const product = products.find((p) => p.id === item.productId)
    if (!product) return []
    const optionIds = item.options ?? []
    let options = ''
    let problem: string | null = null
    try {
      options = optionsText(resolveOptions(product.groups, optionIds).chosen)
    } catch (e) {
      // Os adicionais mudaram depois que o item entrou na sacola.
      problem = e instanceof DomainError ? e.message : 'Confira as opções.'
    }
    return [{ item, index, product, optionIds, options, problem, unitCents: unitPrice(product, optionIds) }]
  })
  const missing = cart.items.length - rows.length
  const subtotal = rows.reduce((sum, r) => sum + r.unitCents * r.item.quantity, 0)

  // Taxa só é conhecida com o endereço completo; até lá, o total diz "+ entrega".
  let fee: number | null = null
  let areaError: string | null = null
  if (fulfillment === 'PICKUP') fee = 0
  else {
    const parsed = addressSchema.safeParse(address)
    if (parsed.success) {
      try {
        fee = resolveDeliveryFee({
          address: parsed.data,
          regions,
          fixedFeeCents: store.deliveryFeeCents,
          freeFromCents: store.freeDeliveryFromCents,
          merchandiseCents: subtotal,
        }).feeCents
      } catch (e) {
        if (e instanceof DomainError) areaError = e.message
      }
    } else if (regions.length === 0) {
      const free = store.freeDeliveryFromCents !== null && subtotal >= store.freeDeliveryFromCents
      fee = free ? 0 : store.deliveryFeeCents
    }
  }
  const total = subtotal + (fee ?? 0)
  const belowMinimum = subtotal < store.minimumOrderCents

  async function fillFromCep(value: string) {
    setAddress((a) => ({ ...a, zipCode: formatCepInput(value) }))
    if (value.replace(/\D/g, '').length !== 8) return
    const found = await searchCep(value)
    if (!found) return
    setAddress((a) => ({
      ...a,
      street: found.street || a.street,
      district: found.district || a.district,
      city: found.city || a.city,
      state: found.state || a.state,
    }))
  }

  function submit() {
    setError(null)
    const broken = rows.find((r) => r.problem)
    if (broken) return setError(`${broken.product.name}: escolha as opções de novo.`)
    const order = {
      customerName: name,
      customerPhone: phone,
      fulfillmentType: fulfillment,
      address: fulfillment === 'DELIVERY' ? address : null,
      paymentMethod: payment as PaymentMethod,
      changeForCents: payment === 'CASH' && change ? parseBRLInput(change) : null,
      expectedTotalCents: total,
      notes: notes || null,
      items: rows.map(({ item, optionIds }) => ({
        optionIds,
        productId: item.productId,
        quantity: item.quantity,
        notes: item.notes || null,
      })),
    }
    // Mesmo conteúdo reenviado usa a mesma chave; mudou algo, é outro pedido.
    const fingerprint = JSON.stringify(order)
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { key: crypto.randomUUID(), fingerprint }
    }
    const input: CheckoutInput = { ...order, idempotencyKey: attempt.current.key }
    const parsed = checkoutSchema.safeParse(input)
    if (!parsed.success) {
      const errors: Record<string, string> = {}
      for (const issue of parsed.error.issues) errors[String(issue.path.at(-1))] ??= fieldMessage(issue.path, issue.message)
      setFieldErrors(errors)
      setError('Confira os campos marcados.')
      const first = Object.keys(errors)[0]
      document.getElementById(`campo-${first}`)?.focus()
      return
    }
    setFieldErrors({})
    if (areaError) return setError(areaError)

    startTransition(async () => {
      try {
        const result = await placeOrder(store.slug, input)
        if (!result.ok) {
          setError(result.error)
          router.refresh()
          return
        }
        recent.remember({
          code: result.code,
          number: result.number,
          at: new Date().toISOString(),
          ...(!customer && { phone }),
          items: rows.map((r) => r.item),
        })
        cart.clear()
        router.push(`/pedido/${result.code}`)
      } catch {
        setError('Sem conexão. Tente de novo: o pedido não será duplicado.')
      }
    })
  }

  const field = (key: keyof typeof EMPTY_ADDRESS, label: string, extra: ComponentProps<'input'> = {}) => (
    <Field
      id={key}
      label={label}
      error={fieldErrors[key]}
      value={address[key]}
      onChange={(e) => setAddress((a) => ({ ...a, [key]: e.target.value }))}
      {...extra}
    />
  )

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-4 pb-44 md:px-6">
      <header className="mb-5 flex items-center gap-3">
        <Link href="/" aria-label="Voltar ao cardápio" className="grid size-12 place-items-center rounded-full bg-muted outline-ring focus-visible:outline-2">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Sacola</h1>
      </header>
      {missing > 0 && (
        <p role="status" className="mb-4 rounded-2xl bg-muted p-4">
          {missing === 1 ? 'Um item saiu' : `${missing} itens saíram`} do cardápio e não {missing === 1 ? 'entra' : 'entram'} neste pedido.
        </p>
      )}
      {rows.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-xl font-bold">Sua sacola está vazia</p>
          <Link href="/" className="mt-5 inline-flex h-13 items-center rounded-full bg-primary px-7 font-bold text-primary-foreground">
            Escolher no cardápio
          </Link>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (!pending) submit()
          }}
          className="grid gap-8 md:grid-cols-[1fr_1fr] md:gap-12"
        >
          <section aria-label="Itens">
            <ul className="divide-y">
              {rows.map(({ item, index, product, options, problem, unitCents }) => (
                <li key={`${item.productId}-${item.notes}-${item.options?.join()}`} className="flex items-center gap-3 py-3 first:pt-0">
                  <ProductImage src={product.imageUrl} alt="" sizes="80px" className="size-20 shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <h2 className="leading-tight font-bold">{product.name}</h2>
                    {options && <p className="text-sm break-words">{options}</p>}
                    {problem && (
                      <Link href={`/produto/${product.slug}`} onClick={() => cart.setQuantity(index, 0)} className="flex min-h-11 items-center text-sm font-bold text-destructive underline underline-offset-4">
                        {problem} Escolher de novo
                      </Link>
                    )}
                    {item.notes && <p className="text-sm break-words text-muted-foreground">{item.notes}</p>}
                    <p className="mt-1 font-semibold">{formatBRL(unitCents * item.quantity)}</p>
                  </div>
                  <Quantity value={item.quantity} label={product.name} onChange={(v) => cart.setQuantity(index, v)} />
                </li>
              ))}
            </ul>
            <GoalBar subtotal={subtotal} minimumCents={store.minimumOrderCents} freeFromCents={fulfillment === 'DELIVERY' ? store.freeDeliveryFromCents : null} className="mt-4 border-2 border-brand-100" />
            <dl className="mt-4 space-y-1.5 rounded-3xl bg-brand-50 p-5">
              <Line label="Itens" value={formatBRL(subtotal)} />
              <Line
                label={fulfillment === 'PICKUP' ? 'Retirada' : 'Entrega'}
                value={fee === null ? 'Informe o endereço' : fee === 0 ? 'Grátis' : formatBRL(fee)}
              />
              <Line label="Total" value={fee === null ? `${formatBRL(total)} + entrega` : formatBRL(total)} strong />
            </dl>
          </section>

          <div className="space-y-8">
            <fieldset className="space-y-3">
              <legend className="mb-3 text-2xl font-extrabold">Como você quer receber?</legend>
              <div className="flex gap-2">
                {store.fulfillmentTypes.map((type) => (
                  <Choice key={type} name="entrega" checked={fulfillment === type} onSelect={() => setFulfillment(type)}>
                    {type === 'DELIVERY' ? 'Entrega' : 'Retirar na loja'}
                  </Choice>
                ))}
              </div>
              {fulfillment === 'PICKUP' ? (
                store.addressLine && <p className="text-muted-foreground">Retire em {store.addressLine}</p>
              ) : (
                <div className="grid grid-cols-6 gap-3">
                  <div className="col-span-3">
                    {field('zipCode', 'CEP', {
                      inputMode: 'numeric',
                      autoComplete: 'postal-code',
                      onChange: (e) => void fillFromCep(e.target.value),
                    })}
                  </div>
                  <div className="col-span-3">{field('number', 'Número')}</div>
                  <div className="col-span-6">{field('street', 'Rua', { autoComplete: 'address-line1' })}</div>
                  <div className="col-span-6">{field('district', 'Bairro', { list: 'bairros' })}</div>
                  <datalist id="bairros">
                    {regions.filter((r) => !r.wholeCity).map((r) => (
                      <option key={r.id} value={r.name} />
                    ))}
                  </datalist>
                  <div className="col-span-4">{field('city', 'Cidade', { autoComplete: 'address-level2' })}</div>
                  <div className="col-span-2">
                    <SearchSelect
                      label="Estado" triggerId="campo-state" value={address.state} error={fieldErrors.state}
                      placeholder="UF" searchPlaceholder="Nome ou sigla" options={STATE_OPTIONS} display={(option) => option.value}
                      onPick={(state) => setAddress((a) => ({ ...a, state }))}
                    />
                  </div>
                  <div className="col-span-6">{field('complement', 'Complemento (opcional)')}</div>
                  <div className="col-span-6">{field('reference', 'Ponto de referência (opcional)')}</div>
                  {areaError && <p role="alert" className="col-span-6 font-semibold text-destructive">{areaError}</p>}
                </div>
              )}
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="mb-3 text-2xl font-extrabold">Quem recebe?</legend>
              {!customer && canLogin && (
                <p className="text-muted-foreground">
                  Já tem cadastro? <Link href="/conta?voltar=sacola" className="font-bold text-foreground underline underline-offset-4">Entrar</Link>
                </p>
              )}
              <Field id="customerName" label="Nome" autoComplete="name" value={name} error={fieldErrors.customerName} onChange={(e) => setName(e.target.value)} />
              {customer && (
                <p className="rounded-2xl bg-brand-50 px-4 py-3">
                  WhatsApp confirmado: <strong>{phone}</strong>
                </p>
              )}
              {!customer && <Field
                id="customerPhone"
                label="WhatsApp com DDD"
                type="tel"
                autoComplete="tel-national"
                value={phone}
                error={fieldErrors.customerPhone}
                onChange={(e) => setPhone(formatBrazilianPhoneInput(e.target.value))}
              />}
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="text-2xl font-extrabold">Pagamento</legend>
              <p className="pb-1 text-muted-foreground">
                Você paga {fulfillment === 'PICKUP' ? 'na retirada' : 'na entrega'}, direto para a loja.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {store.paymentMethods.map((method) => (
                  <Choice key={method} name="pagamento" checked={payment === method} onSelect={() => setPayment(method)}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </Choice>
                ))}
              </div>
              {payment === 'CASH' && (
                <Field
                  id="changeForCents"
                  label="Troco para quanto? (opcional)"
                  inputMode="numeric"
                  value={change}
                  error={fieldErrors.changeForCents}
                  onChange={(e) => setChange(formatBRLInput(e.target.value))}
                />
              )}
              <Field id="notes" label="Recado para a loja (opcional)" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </fieldset>
          </div>

          <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
            <div className="mx-auto max-w-5xl md:px-2">
              {(error || belowMinimum || !open) && (
                <p role="alert" className="mb-2 text-center font-semibold text-destructive">
                  {!open
                    ? 'A loja está fechada agora.'
                    : belowMinimum
                      ? `Faltam ${formatBRL(store.minimumOrderCents - subtotal)} para o pedido mínimo.`
                      : error}
                </p>
              )}
              <button
                type="submit"
                disabled={pending || !open || belowMinimum}
                className="flex h-14 w-full items-center justify-between gap-3 rounded-full bg-primary px-6 text-lg font-bold text-primary-foreground outline-offset-2 outline-ring focus-visible:outline-2 disabled:opacity-50"
              >
                <span>{pending ? 'Enviando…' : 'Fazer pedido'}</span>
                <span>{fee === null ? `${formatBRL(total)} + entrega` : formatBRL(total)}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </main>
  )
}

const FIELD_MESSAGES: Record<string, string> = {
  customerName: 'Informe seu nome.',
  customerPhone: 'Informe um telefone com DDD.',
  zipCode: 'CEP inválido.',
  street: 'Informe a rua.',
  number: 'Informe o número.',
  district: 'Informe o bairro.',
  city: 'Informe a cidade.',
  state: 'Escolha o estado.',
}
function fieldMessage(path: PropertyKey[], fallback: string) {
  return FIELD_MESSAGES[String(path.at(-1))] ?? fallback
}

function Field({ id, label, error, ...props }: { id: string; label: string; error?: string } & ComponentProps<'input'>) {
  return (
    <div>
      <label htmlFor={`campo-${id}`} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <Input
        id={`campo-${id}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `erro-${id}` : undefined}
        className="h-12 rounded-xl px-4 text-base md:text-base"
        {...props}
      />
      {error && (
        <p id={`erro-${id}`} className="mt-1 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function Choice({ name, checked, onSelect, children }: { name: string; checked: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <label
      className={cn(
        'flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-2xl border-2 px-3 text-center font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
        checked ? 'border-brand-strong bg-brand-50' : 'border-border'
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="sr-only" />
      {children}
    </label>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-4', strong && 'pt-1 text-xl font-extrabold')}>
      <dt>{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  )
}
