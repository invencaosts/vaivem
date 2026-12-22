import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { SalesChart } from '@/components/admin/sales-chart'
import { Toggle } from '@/components/admin/toggle'
import { ProductImage } from '@/components/store/product-image'
import { getDb } from '@/db'
import { can } from '@/domain/access'
import { formatBRL } from '@/domain/money'
import { PAYMENT_METHOD_LABELS } from '@/domain/order'
import { cn } from '@/lib/utils'
import { getSession, requireAdmin } from '@/server/auth'
import { getDashboard, PERIODS, type Period } from '@/server/dashboard'
import { setAcceptingOrders } from '../actions'

const LABELS: Record<Period, { tab: string; sales: string; versus: string }> = {
  hoje: { tab: 'Hoje', sales: 'Vendas de hoje', versus: 'que ontem até esta hora' },
  '7d': { tab: '7 dias', sales: 'Vendas em 7 dias', versus: 'que nos 7 dias anteriores' },
  '30d': { tab: '30 dias', sales: 'Vendas em 30 dias', versus: 'que nos 30 dias anteriores' },
}
const card = 'rounded-[28px] bg-white p-6'

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ periodo?: string }>
}) {
  const store = await requireAdmin((await params).slug, 'dashboard')
  const session = await getSession()
  const managesOrders = session !== null && can(session.user, 'orders')
  const asked = (await searchParams).periodo
  const period: Period = asked && Object.hasOwn(PERIODS, asked) ? (asked as Period) : 'hoje'
  const data = await getDashboard(getDb(), store, period)
  const { current, previous, customers, now } = data
  const average = (t: typeof current) => (t.orders > 0 ? Math.round(t.salesCents / t.orders) : 0)
  const paid = data.payments.reduce((sum, p) => sum + p.orders, 0)
  const best = data.top[0]?.quantity ?? 1
  const date = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: store.timeZone }).format(new Date())
  const points = data.series.map(({ key, ...rest }) => {
    if (period === 'hoje') return { ...rest, label: `${Number(key)}h`, longLabel: `Das ${Number(key)}h às ${Number(key) + 1}h` }
    const day = new Date(`${key}T12:00:00Z`)
    const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' }).format(day)
    return {
      ...rest,
      label: period === '7d' ? format({ weekday: 'short' }).replace('.', '') : format({ day: '2-digit', month: '2-digit' }),
      longLabel: format({ weekday: 'short', day: '2-digit', month: '2-digit' }),
    }
  })

  return (
    <>
      <PageHeader title="Visão geral" description={date[0].toUpperCase() + date.slice(1)}>
        {managesOrders && (
          <div className="rounded-full bg-white px-5 py-0.5">
            <Toggle checked={store.acceptingOrders} label="Recebendo pedidos" showLabel action={setAcceptingOrders} />
          </div>
        )}
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label={LABELS[period].sales} className="rounded-[28px] bg-brand-950 p-6 text-white md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-sans font-semibold text-brand-100">{LABELS[period].sales}</h2>
              <p className="mt-1 font-heading text-5xl leading-none font-extrabold tracking-tight md:text-7xl">{formatBRL(current.salesCents)}</p>
              <Delta now={current.salesCents} before={previous.salesCents} versus={LABELS[period].versus} />
            </div>
            <nav aria-label="Período" className="flex rounded-full bg-brand-900 p-1">
              {(Object.keys(PERIODS) as Period[]).map((p) => (
                <Link
                  key={p}
                  href={p === 'hoje' ? '/painel' : `/painel?periodo=${p}`}
                  aria-current={p === period ? 'page' : undefined}
                  className={cn('flex h-11 items-center rounded-full px-4 font-semibold outline-white focus-visible:outline-2', p === period ? 'bg-white text-ink' : 'text-brand-100')}
                >
                  {LABELS[p].tab}
                </Link>
              ))}
            </nav>
          </div>
          <div className="mt-8">
            {current.orders > 0 ? (
              <SalesChart points={points} />
            ) : (
              <div className="grid h-52 place-items-center rounded-2xl bg-brand-900 p-6 text-center">
                <p className="max-w-sm text-brand-100">Nenhuma venda neste período. Compartilhe o endereço da loja para receber o primeiro pedido.</p>
              </div>
            )}
          </div>
        </section>

        <section className="flex flex-col rounded-[28px] bg-primary p-6 text-primary-foreground">
          <h2 className="text-2xl font-extrabold">Agora na loja</h2>
          <dl className="mt-3 flex-1">
            {([
              ['Esperando você aceitar', now.waiting],
              ['Em preparo', now.preparing],
              ['Prontos', now.ready],
              ['A caminho', now.onTheWay],
            ] as const).map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 border-t border-current/25 py-3 first:border-0">
                <dt className="font-semibold">{label}</dt>
                <dd className="font-heading text-4xl leading-none font-extrabold">{value}</dd>
              </div>
            ))}
          </dl>
          {managesOrders && <Link href="/painel/pedidos" className="mt-3 flex h-13 items-center justify-between rounded-full bg-primary-foreground px-6 font-bold text-primary outline-offset-2 outline-current focus-visible:outline-2">
            Abrir pedidos <ArrowRight aria-hidden className="size-5" />
          </Link>}
        </section>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Pedidos" value={current.orders} note={`${previous.orders} no período anterior`} />
        <Stat label="Valor médio" value={formatBRL(average(current))} note={`${formatBRL(average(previous))} no período anterior`} />
        <Stat label="Clientes" value={customers.total} note={`${customers.returning} já ${customers.returning === 1 ? 'tinha' : 'tinham'} comprado antes`} />
        <Stat label="Cancelados" value={current.cancelled} note={`${previous.cancelled} no período anterior`} />
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className={card}>
          <h2 className="text-2xl font-extrabold">Mais vendidos</h2>
          {data.top.length === 0 && <p className="mt-3 text-muted-foreground">Aparecem aqui depois da primeira venda.</p>}
          <ol className="mt-4 space-y-4">
            {data.top.map((product) => (
              <li key={product.id} className="flex items-center gap-4">
                <ProductImage src={product.imageUrl} alt="" sizes="64px" className="size-16 shrink-0 rounded-2xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-3">
                    <Link href={`/painel/produtos?editar=${product.id}`} className="truncate font-bold underline-offset-4 hover:underline">{product.name}</Link>
                    <span className="font-bold whitespace-nowrap">{product.quantity} un.</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-r-[4px] bg-brand-100">
                    <div className="h-full rounded-r-[4px] bg-brand-strong" style={{ width: `${(product.quantity / best) * 100}%` }} />
                  </div>
                  <span className="mt-1 block text-sm text-muted-foreground">{formatBRL(product.salesCents)} em vendas</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className={card}>
          <h2 className="text-2xl font-extrabold">Como pagam</h2>
          {paid === 0 && <p className="mt-3 text-muted-foreground">Sem pedidos no período.</p>}
          <ul className="mt-4 space-y-5">
            {data.payments.map(({ method, orders }) => (
              <li key={method}>
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">{PAYMENT_METHOD_LABELS[method]}</span>
                  <strong>{Math.round((orders / paid) * 100)}%</strong>
                </div>
                <div className="mt-1.5 h-2 rounded-r-[4px] bg-brand-100">
                  <div className="h-full rounded-r-[4px] bg-brand-strong" style={{ width: `${(orders / paid) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}

function Delta({ now, before, versus }: { now: number; before: number; versus: string }) {
  if (before === 0) return <p className="mt-3 text-brand-100">Sem vendas no período anterior para comparar.</p>
  const change = Math.round(((now - before) / before) * 100)
  const Icon = change >= 0 ? ArrowUpRight : ArrowDownRight
  return (
    <p className="mt-3 flex items-center gap-1.5 text-brand-100">
      <Icon aria-hidden className="size-5" />
      {change === 0 ? 'Igual ao período anterior' : <span><strong className="text-white">{Math.abs(change)}% {change > 0 ? 'a mais' : 'a menos'}</strong> {versus}</span>}
    </p>
  )
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <div className="rounded-[28px] bg-white p-5 md:p-6">
      <dt className="font-semibold text-muted-foreground">{label}</dt>
      <dd>
        <span className="mt-1 block font-heading text-3xl font-extrabold tracking-tight md:text-4xl">{value}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{note}</span>
      </dd>
    </div>
  )
}
