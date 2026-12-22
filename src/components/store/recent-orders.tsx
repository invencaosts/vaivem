'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCart, useRecentOrders, type RecentOrder } from '@/lib/cart'

interface Props { slug: string; names: Record<string, string>; history: RecentOrder[] | null }

/** Junta os pedidos da conta com os feitos neste aparelho antes de entrar. */
export function RecentOrders({ slug, names, history }: Props) {
  const router = useRouter()
  const cart = useCart(slug)
  const { orders: local } = useRecentOrders(slug)
  const orders = [...(history ?? []), ...local.filter((o) => !history?.some((h) => h.code === o.code))].sort((a, b) =>
    b.at.localeCompare(a.at)
  )
  if (orders.length === 0) {
    return <p className="text-muted-foreground">{history ? 'Seus pedidos aparecem aqui.' : 'Os pedidos feitos neste aparelho aparecem aqui.'}</p>
  }
  return (
    <ul className="space-y-3">
      {orders.map((order) => {
        const available = order.items.filter((item) => item.productId in names)
        return (
          <li key={order.code} className="rounded-3xl bg-brand-50 p-5">
            <h2 className="text-lg font-extrabold">
              Pedido {order.number}, {new Date(order.at).toLocaleDateString('pt-BR')}
            </h2>
            <p className="mt-1 text-muted-foreground">
              {available.map((i) => `${i.quantity}x ${names[i.productId]}`).join(', ') || 'Itens fora do cardápio atual'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={available.length === 0}
                onClick={() => {
                  cart.replace(available)
                  router.push('/sacola')
                }}
                className="h-12 rounded-full bg-primary px-6 font-bold text-primary-foreground disabled:opacity-50"
              >
                Pedir de novo
              </button>
              <Link href={`/pedido/${order.code}`} className="flex h-12 items-center rounded-full bg-background px-6 font-bold">
                Acompanhar
              </Link>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
