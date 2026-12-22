import Link from 'next/link'
import { ActionForm, CheckField, MoneyField, TextField } from '@/components/admin/form'
import { buttonClass } from '@/components/admin/styles'
import { PageHeader } from '@/components/admin/page-header'
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '@/domain/order'
import { requireAdmin } from '@/server/auth'
import { getRegions } from '@/server/storefront'
import { saveDelivery } from '../../actions'

const card = 'rounded-[28px] bg-white p-6'

export default async function DeliveryPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'delivery')
  const regions = await getRegions(store.id)
  return (
    <>
      <PageHeader title="Entrega e pagamento" description="Quanto custa, onde chega e como o cliente paga." />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <ActionForm action={saveDelivery} submit="Salvar" className={`${card} grid gap-4 sm:grid-cols-2`} buttonClassName="sm:col-span-2">
          <fieldset className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
            <legend className="mb-3 text-2xl font-extrabold">Como o cliente recebe</legend>
            <CheckField label="Entrega" name="fulfillment" value="DELIVERY" defaultChecked={store.fulfillmentTypes.includes('DELIVERY')} />
            <CheckField label="Retirada na loja" name="fulfillment" value="PICKUP" defaultChecked={store.fulfillmentTypes.includes('PICKUP')} />
          </fieldset>
          <MoneyField label="Taxa fixa (R$)" name="fee" cents={store.deliveryFeeCents} hint="Usada só se não houver bairros." />
          <MoneyField label="Grátis a partir de (R$)" name="freeFrom" cents={store.freeDeliveryFromCents} hint="Vazio: nunca é grátis." />
          <MoneyField label="Pedido mínimo (R$)" name="minimum" cents={store.minimumOrderCents} />
          <TextField label="Prazo mostrado ao cliente" name="prepTime" defaultValue={store.prepTime ?? ''} placeholder="30 a 40 min" maxLength={40} />
          <fieldset className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
            <legend className="mb-3 text-2xl font-extrabold">Formas de pagamento</legend>
            {PAYMENT_METHODS.map((m) => (
              <CheckField key={m} label={PAYMENT_METHOD_LABELS[m]} name="payment" value={m} defaultChecked={store.paymentMethods.includes(m)} />
            ))}
          </fieldset>
        </ActionForm>

        <section className="rounded-[28px] bg-brand-950 p-6 text-white">
          <h2 className="text-2xl font-extrabold">Bairros atendidos</h2>
          <p className="mt-2 text-brand-100">
            {regions.length === 0
              ? 'Hoje a loja entrega em qualquer endereço, com a taxa fixa. Puxe os bairros da sua cidade direto do mapa.'
              : `${regions.length} ${regions.length === 1 ? 'área cadastrada' : 'áreas cadastradas'}, cada uma com sua taxa.`}
          </p>
          <Link href="/painel/bairros" className={`${buttonClass} mt-5`}>Abrir bairros</Link>
        </section>
      </div>
    </>
  )
}
