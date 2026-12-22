import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound, redirect } from 'next/navigation'
import { ActionForm, TextField } from '@/components/admin/form'
import { DevCredit } from '@/components/dev-credit'
import { Logo } from '@/components/logo'
import { StoreLogo } from '@/components/store-logo'
import { homeFor } from '@/domain/access'
import { getSession } from '@/server/auth'
import { getStore } from '@/server/storefront'
import { signIn } from '../actions'

export const metadata: Metadata = { title: 'Entrar no painel', robots: { index: false } }

export default async function LoginPage({ params }: PageProps<'/s/[slug]/painel/login'>) {
  const store = await getStore((await params).slug)
  if (!store) notFound()
  const session = await getSession()
  if (session?.store.id === store.id) redirect(homeFor(session.user))
  return (
    <main className="grid flex-1 bg-brand-950 lg:grid-cols-[1.15fr_1fr]">
      <section className="relative isolate flex min-h-56 flex-col justify-between overflow-hidden p-6 text-white lg:p-12">
        {store.coverUrl && <Image src={store.coverUrl} alt="" fill preload sizes="(min-width: 1024px) 55vw, 100vw" className="-z-20 object-cover" />}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-brand-950 via-brand-950/70 to-brand-950/40" />
        <Logo className="text-3xl" markClassName="size-11" />
        <p className="max-w-lg font-heading text-4xl leading-none font-extrabold tracking-tight text-balance lg:text-7xl">Sua loja, seu ritmo, seus pedidos.</p>
      </section>
      <section className="grid place-items-center rounded-t-[34px] bg-white p-6 py-10 lg:rounded-none lg:rounded-l-[44px]">
        <div className="w-full max-w-sm">
          <StoreLogo name={store.name} src={store.logoUrl} className="size-16 text-xl" />
          <h1 className="mt-5 text-4xl leading-none font-extrabold tracking-tight">Painel da {store.name}</h1>
          <ActionForm action={signIn.bind(null, store.slug)} submit="Entrar" className="mt-7 grid gap-4">
            <TextField label="E-mail" name="email" type="email" autoComplete="username" required />
            <TextField label="Senha" name="password" type="password" autoComplete="current-password" required />
          </ActionForm>
          <DevCredit className="mt-8 text-muted-foreground" />
        </div>
      </section>
    </main>
  )
}
