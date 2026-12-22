import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import type { OrderStatus, PaymentMethod } from '../domain/order'

export const PERIODS = { hoje: 1, '7d': 7, '30d': 30 } as const
export type Period = keyof typeof PERIODS

interface Totals {
  salesCents: number
  orders: number
  cancelled: number
}

/** Números do painel, sempre no fuso da loja. Cancelado e recusado não contam como venda. */
export async function getDashboard(db: Db, store: { id: string; timeZone: string }, period: Period) {
  const days = PERIODS[period]
  const tz = store.timeZone
  const midnight = sql`date_trunc('day', now() at time zone ${tz})`
  const start = sql`((${midnight} - make_interval(days => ${days - 1})) at time zone ${tz})`
  // Compara com o mesmo trecho do período anterior: hoje até agora contra ontem até esta hora.
  const previousStart = sql`((${midnight} - make_interval(days => ${2 * days - 1})) at time zone ${tz})`
  const previousEnd = sql`(((now() at time zone ${tz}) - make_interval(days => ${days})) at time zone ${tz})`
  const sold = sql`p.status not in ('CANCELLED', 'REJECTED')`
  const mine = sql`p.loja_id = ${store.id}`
  const totals = (from: typeof start, to: typeof start) => sql`
    select coalesce(sum(p.total_centavos) filter (where ${sold}), 0)::float8 as "salesCents",
           (count(*) filter (where ${sold}))::int as orders,
           (count(*) filter (where not ${sold}))::int as cancelled
    from pedidos p where ${mine} and p.criado_em >= ${from} and p.criado_em <= ${to}`
  const all = async <T>(query: ReturnType<typeof sql>) => [...(await db.execute(query))] as unknown as T[]

  const [[current], [previous], buckets, top, payments, [customers], stages, [{ today }]] = await Promise.all([
    all<Totals>(totals(start, sql`now()`)),
    all<Totals>(totals(previousStart, previousEnd)),
    all<{ key: string; salesCents: number; orders: number }>(sql`
      select to_char(p.criado_em at time zone ${tz}, ${period === 'hoje' ? 'HH24' : 'YYYY-MM-DD'}) as key,
             sum(p.total_centavos)::float8 as "salesCents", count(*)::int as orders
      from pedidos p where ${mine} and ${sold} and p.criado_em >= ${start} group by 1`),
    all<{ id: string; name: string; imageUrl: string | null; quantity: number; salesCents: number }>(sql`
      select pr.id, pr.nome as name, pr.url_imagem as "imageUrl",
             sum(i.quantidade)::int as quantity, sum(i.total_centavos)::float8 as "salesCents"
      from itens_pedido i join pedidos p on p.id = i.pedido_id join produtos pr on pr.id = i.produto_id
      where ${mine} and ${sold} and p.criado_em >= ${start}
      group by pr.id order by quantity desc, "salesCents" desc limit 5`),
    all<{ method: PaymentMethod; orders: number }>(sql`
      select p.metodo_pagamento as method, count(*)::int as orders
      from pedidos p where ${mine} and ${sold} and p.criado_em >= ${start}
      group by 1 order by 2 desc`),
    all<{ total: number; returning: number }>(sql`
      select count(*)::int as total, (count(*) filter (where antigo))::int as returning from (
        select p.telefone_cliente, exists (
          select 1 from pedidos a where a.loja_id = ${store.id} and a.telefone_cliente = p.telefone_cliente
            and a.criado_em < ${start} and a.status not in ('CANCELLED', 'REJECTED')) as antigo
        from pedidos p where ${mine} and ${sold} and p.criado_em >= ${start} group by p.telefone_cliente) c`),
    all<{ status: OrderStatus; orders: number }>(sql`
      select p.status, count(*)::int as orders from pedidos p
      where ${mine} and p.status not in ('DELIVERED', 'CANCELLED', 'REJECTED') group by 1`),
    all<{ today: string }>(sql`select to_char(now() at time zone ${tz}, 'YYYY-MM-DD HH24') as today`),
  ])

  const [date, hour] = today.split(' ')
  const keys =
    period === 'hoje'
      ? Array.from({ length: Number(hour) + 1 }, (_, h) => String(h).padStart(2, '0'))
      : Array.from({ length: days }, (_, i) => {
          const day = new Date(`${date}T12:00:00Z`)
          day.setUTCDate(day.getUTCDate() - (days - 1 - i))
          return day.toISOString().slice(0, 10)
        })
  // Hoje, começa na primeira venda para não abrir com a madrugada vazia.
  const first = period === 'hoje' ? keys.findIndex((k) => buckets.some((b) => b.key === k)) : 0
  const series = keys.slice(Math.max(0, first)).map((key) => {
    const found = buckets.find((b) => b.key === key)
    return { key, salesCents: found?.salesCents ?? 0, orders: found?.orders ?? 0 }
  })
  const stage = (...wanted: OrderStatus[]) =>
    stages.filter((s) => wanted.includes(s.status)).reduce((sum, s) => sum + s.orders, 0)
  return {
    current,
    previous,
    series: first < 0 ? [] : series,
    top,
    payments,
    customers,
    now: {
      waiting: stage('PENDING'),
      preparing: stage('CONFIRMED', 'PREPARING'),
      ready: stage('READY'),
      onTheWay: stage('OUT_FOR_DELIVERY'),
    },
  }
}
