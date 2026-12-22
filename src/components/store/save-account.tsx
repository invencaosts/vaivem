'use client'

import { toast } from 'sonner'
import { useRecentOrders } from '@/lib/cart'
import { PhoneLogin } from './phone-login'

/** Depois do pedido: confirma o número e o cadastro nasce com o nome e o endereço usados. */
export function SaveAccount({ slug, code }: { slug: string; code: string }) {
  // Só o aparelho que fez o pedido sabe o telefone; quem recebeu o link não o vê.
  const phone = useRecentOrders(slug).orders.find((order) => order.code === code)?.phone
  if (!phone) return null
  return (
    <section>
      <h2 className="mb-1 text-2xl font-extrabold">Salvar meu cadastro</h2>
      <p className="mb-3 text-muted-foreground">Na próxima, seu nome e endereço já vêm preenchidos.</p>
      <PhoneLogin key={phone} slug={slug} initialPhone={phone} onDone={() => toast.success('Cadastro salvo')} />
    </section>
  )
}
