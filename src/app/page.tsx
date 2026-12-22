import { DevCredit } from '@/components/dev-credit'
import { Logo } from '@/components/logo'

export default function Home() {
  return (
    <main className="flex flex-1 flex-col justify-between overflow-hidden bg-brand-950 p-6 text-white md:p-12">
      <Logo className="text-3xl" markClassName="size-11" />
      <div className="py-16">
        <h1 className="max-w-5xl text-6xl leading-[.92] font-extrabold tracking-tight text-balance text-brand-on-dark md:text-9xl">
          O delivery é seu. O site também.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-brand-100 md:text-xl">
          Cada loja com endereço, cor e cardápio próprios. O cliente pede direto, e você cuida de tudo em um painel.
        </p>
      </div>
      <footer className="flex flex-wrap items-end justify-between gap-6 text-brand-100">
        <p className="max-w-md">Para entrar no painel, abra o endereço da sua loja e acrescente /painel.</p>
        <DevCredit />
      </footer>
    </main>
  )
}
