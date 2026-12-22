import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="grid flex-1 place-items-center p-6 text-center">
      <div>
        <h1 className="text-3xl font-extrabold">Página não encontrada</h1>
        <p className="mt-2 text-muted-foreground">Confira o endereço ou volte ao início.</p>
        <Link href="/" className="mt-5 inline-flex h-12 items-center rounded-full bg-brand-950 px-6 font-bold text-white">
          Voltar ao início
        </Link>
      </div>
    </main>
  )
}
