import { notFound } from 'next/navigation'
import { Motorbike, Clock, ShoppingBasket, Store } from 'lucide-react'
import { DevCredit } from '@/components/dev-credit'
import { Logo } from '@/components/logo'
import { StoreLogo } from '@/components/store-logo'
import { HeroStage } from '@/components/store/hero-stage'
import { OrderAgain } from '@/components/store/order-again'
import { Menu } from '@/components/store/menu'
import { fromIntervals } from '@/domain/hours-form'
import { formatBRL } from '@/domain/money'
import { PAYMENT_METHOD_LABELS } from '@/domain/order'
import { getCustomer, getCustomerOrders } from '@/server/customer'
import { getHours, getMenu, getPopularIds, getRegions, getStore, isStoreOpen } from '@/server/storefront'

const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export default async function StorePage({ params }: PageProps<'/s/[slug]'>) {
  const store = await getStore((await params).slug)
  if (!store) notFound()
  const customer = await getCustomer(store.id)
  const [menu, regions, state, hours, popularIds, history] = await Promise.all([
    getMenu(store.id),
    getRegions(store.id),
    isStoreOpen(store),
    getHours(store.id),
    getPopularIds(store.id),
    customer ? getCustomerOrders(customer.id, 1) : [],
  ])
  const fees = regions.length > 0 ? regions.map((r) => r.feeCents) : [store.deliveryFeeCents]
  const minimumFee = Math.min(...fees)
  const delivers = store.fulfillmentTypes.includes('DELIVERY')
  const facts = [
    delivers && store.prepTime && { icon: Clock, text: store.prepTime },
    delivers && {
      icon: Motorbike,
      text: minimumFee === 0 ? 'Entrega grátis' : `Entrega ${new Set(fees).size > 1 ? 'a partir de ' : ''}${formatBRL(minimumFee)}`,
    },
    store.fulfillmentTypes.includes('PICKUP') && { icon: Store, text: 'Retire na loja' },
    store.minimumOrderCents > 0 && { icon: ShoppingBasket, text: `Mínimo ${formatBRL(store.minimumOrderCents)}` },
  ].filter((fact) => fact !== false && fact !== null && fact !== '')
  const week = fromIntervals(hours)
  const products = menu.flatMap((c) => c.products)
  // Na capa, os mais pedidos primeiro; loja nova completa com a ordem do cardápio.
  const ranked = [...popularIds.flatMap((id) => products.find((p) => p.id === id) ?? []), ...products]
  const stage = [...new Set(ranked)].filter((p) => p.imageUrl && p.stock !== 0).slice(0, 4)
  const alwaysOpen = week.every((day) => day === null)

  return (
    <>
      <main>
        <HeroStage slug={store.slug} coverUrl={store.coverUrl} title={store.headline ?? store.name} tagline={store.tagline} dishes={stage}>
          <header className="flex items-center justify-between gap-3 p-4 md:p-6">
            <span className="flex min-w-0 items-center gap-3 rounded-[22px] bg-white p-1.5 pr-5 text-ink">
              <StoreLogo name={store.name} src={store.logoUrl} />
              <strong className="truncate font-heading text-xl font-extrabold">{store.name}</strong>
            </span>
            <span className="flex shrink-0 items-center gap-2 rounded-full bg-brand-950/80 px-4 py-2.5 font-semibold">
              <span aria-hidden className={`size-2.5 rounded-full ${state.open ? 'bg-emerald-400' : 'bg-red-400'}`} />
              {state.open ? 'Aberto' : 'Fechado'}
            </span>
          </header>
        </HeroStage>

        {facts.length > 0 && (
          <ul className="mx-auto flex max-w-7xl flex-wrap gap-x-8 gap-y-2 px-5 pt-5 font-semibold md:px-6">
            {facts.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2">
                <Icon aria-hidden className="size-5 text-brand-strong" /> {text}
              </li>
            ))}
          </ul>
        )}
        {!state.open && (
          <p role="status" className="mx-4 mt-4 max-w-7xl rounded-2xl bg-brand-100 p-4 font-semibold text-brand-950 md:mx-6 xl:mx-auto">
            {state.nextOpensAt
              ? `Loja fechada agora. Abre ${new Intl.DateTimeFormat('pt-BR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: store.timeZone }).format(new Date(state.nextOpensAt))}.`
              : 'A loja não está recebendo pedidos agora.'}
          </p>
        )}
        <OrderAgain slug={store.slug} products={products} history={history} firstName={customer?.name?.split(' ')[0] ?? null} />
        <Menu slug={store.slug} categories={menu} popularIds={popularIds} />
      </main>

      <footer className="mt-auto rounded-t-[36px] bg-brand-950 px-5 pt-12 pb-32 text-white md:px-6">
        <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="font-heading text-4xl leading-none font-extrabold tracking-tight md:text-5xl">{store.name}</p>
            {store.addressLine && <p className="mt-4 text-brand-100">{store.addressLine}</p>}
          </div>
          <div>
            <h2 className="text-xl font-extrabold">Horários</h2>
            {alwaysOpen ? (
              <p className="mt-3 text-brand-100">{state.open ? 'Aberto todos os dias' : 'Sem pedidos no momento'}</p>
            ) : (
              <dl className="mt-3 space-y-1 text-brand-100">
                {week.map((day, index) => (
                  <div key={DAYS[index]} className="flex max-w-60 justify-between gap-4">
                    <dt>{DAYS[index]}</dt>
                    <dd>{day ? `${day.opensAt} às ${day.closesAt}` : 'Fechado'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div>
            <h2 className="text-xl font-extrabold">Pagamento</h2>
            <ul className="mt-3 space-y-1 text-brand-100">
              {store.paymentMethods.map((method) => <li key={method}>{PAYMENT_METHOD_LABELS[method]}</li>)}
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-12 flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-brand-800 pt-6 text-brand-100">
          <p className="flex items-center gap-3">
            Loja feita com <Logo className="text-xl text-white" markClassName="size-7" />
          </p>
          <DevCredit />
        </div>
      </footer>
    </>
  )
}
