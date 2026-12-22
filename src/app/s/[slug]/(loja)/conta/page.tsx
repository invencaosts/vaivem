import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ReceiptText } from 'lucide-react'
import { StoreLogo } from '@/components/store-logo'
import { ProfileForm } from '@/components/store/account'
import { PhoneLogin } from '@/components/store/phone-login'
import { formatBrazilianPhoneInput } from '@/domain/input'
import { getCustomer } from '@/server/customer'
import { getStore } from '@/server/storefront'
import { leaveCustomer } from '../../actions'

export const metadata: Metadata = { title: 'Minha conta', robots: { index: false } }

export default async function AccountPage({ params, searchParams }: PageProps<'/s/[slug]/conta'>) {
  const goTo = (await searchParams).voltar === 'sacola' ? '/sacola' : undefined
  const store = await getStore((await params).slug)
  if (!store) notFound()
  const customer = await getCustomer(store.id)
  if (customer) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 pt-6 pb-32">
        <h1 className="text-4xl font-extrabold tracking-tight">{customer.name ? `Oi, ${customer.name.split(' ')[0]}` : 'Complete seu cadastro'}</h1>
        <div className="mt-4 mb-8 flex flex-wrap items-center justify-between gap-x-4 rounded-3xl bg-brand-50 px-5 py-3">
          <p>WhatsApp confirmado<strong className="block text-lg">{formatBrazilianPhoneInput(customer.phone)}</strong></p>
          <form action={leaveCustomer}><button className="min-h-11 font-semibold underline underline-offset-4">Sair</button></form>
        </div>
        <ProfileForm slug={store.slug} name={customer.name} address={customer.address} />
        <Link href="/pedidos" className="mt-6 flex min-h-12 items-center justify-center gap-2 font-bold"><ReceiptText aria-hidden className="size-5" /> Ver meus pedidos</Link>
      </main>
    )
  }
  return (
    <main className="grid flex-1 md:grid-cols-2">
      <div className="relative isolate flex min-h-56 flex-col justify-end overflow-hidden rounded-b-[36px] bg-brand-950 p-6 text-white md:m-3 md:mr-0 md:rounded-[36px] md:p-12">
        {store.coverUrl && <Image src={store.coverUrl} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="-z-20 object-cover" />}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-brand-950 via-brand-950/50 to-brand-950/10" />
        <StoreLogo name={store.name} src={store.logoUrl} />
        <p className="mt-4 font-heading text-4xl leading-none font-extrabold tracking-tight text-balance md:text-6xl">Seu pedido de sempre, mais rápido.</p>
      </div>
      <div className="mx-auto w-full max-w-md self-center px-4 pt-8 pb-32 md:pb-8">
        <h1 className="text-4xl font-extrabold tracking-tight">Entrar</h1>
        <p className="mt-2 mb-6 text-muted-foreground">Sem senha: a gente confirma pelo seu WhatsApp. Se for sua primeira vez, o cadastro é criado na hora.</p>
        {store.whatsappOnline
          ? <PhoneLogin slug={store.slug} goTo={goTo} />
          : <p className="rounded-3xl bg-brand-50 p-5">O acesso está fora do ar agora. Você pode pedir normalmente, sem entrar.</p>}
      </div>
    </main>
  )
}
