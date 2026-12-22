'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import {
  BadgePercent, Clock, ExternalLink, LayoutGrid, ListPlus, LogOut, Menu, Package, Palette, ReceiptText, Tags, Truck, MapPinned, Motorbike, Users, MessageCircle, type LucideIcon,
} from 'lucide-react'
import { signOut } from '@/app/s/[slug]/painel/actions'
import { DevCredit } from '@/components/dev-credit'
import { Logo } from '@/components/logo'
import { StoreLogo } from '@/components/store-logo'
import { can, ROLE_LABELS, type Access, type Permission } from '@/domain/access'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

interface Item { href: string; label: string; icon: LucideIcon; area: Permission | 'master' }
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Operação',
    items: [
      { area: 'dashboard', href: '/painel', label: 'Visão geral', icon: LayoutGrid },
      { area: 'orders', href: '/painel/pedidos', label: 'Pedidos', icon: ReceiptText },
      { area: 'deliveries', href: '/painel/entregas', label: 'Entregas', icon: Motorbike },
    ],
  },
  {
    title: 'Cardápio',
    items: [
      { area: 'catalog', href: '/painel/produtos', label: 'Produtos', icon: Package },
      { area: 'catalog', href: '/painel/categorias', label: 'Categorias', icon: Tags },
      { area: 'catalog', href: '/painel/adicionais', label: 'Adicionais', icon: ListPlus },
      { area: 'catalog', href: '/painel/promocoes', label: 'Promoções', icon: BadgePercent },
    ],
  },
  {
    title: 'Loja',
    items: [
      { area: 'delivery', href: '/painel/entrega', label: 'Entrega e pagamento', icon: Truck },
      { area: 'delivery', href: '/painel/bairros', label: 'Bairros atendidos', icon: MapPinned },
      { area: 'delivery', href: '/painel/horarios', label: 'Horários', icon: Clock },
      { area: 'site', href: '/painel/aparencia', label: 'Meu site', icon: Palette },
      { area: 'master', href: '/painel/usuarios', label: 'Usuários', icon: Users },
      { area: 'whatsapp', href: '/painel/whatsapp', label: 'WhatsApp', icon: MessageCircle },
    ],
  },
]
interface Props { store: { name: string; logoUrl: string | null }; user: Access & { name: string }; open: boolean; waiting: number }

const allowed = (user: Access, { area }: Item) => (area === 'master' ? user.role === 'MASTER' : can(user, area))

export function AdminNav(props: Props) {
  const pathname = usePathname()
  const [menu, setMenu] = useState(false)
  const isActive = (href: string) => (href === '/painel' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`))
  const mobile = GROUPS.flatMap((g) => g.items).filter((item) => allowed(props.user, item)).slice(0, 4)

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col overflow-y-auto bg-brand-950 p-5 text-white [scrollbar-color:var(--brand-700)_transparent] [scrollbar-width:thin] lg:flex">
        <Content {...props} isActive={isActive} />
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between bg-brand-950 px-4 text-white lg:hidden">
        <Logo className="text-xl" markClassName="size-8" />
        <span className="flex min-w-0 items-center gap-3 pl-4">
          <span className="truncate font-semibold">{props.user.name}</span>
          <StoreLogo name={props.store.name} src={props.store.logoUrl} className="size-10 rounded-xl text-sm" />
        </span>
      </header>

      <nav aria-label="Painel" className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col bg-brand-950 px-1 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))] text-white lg:hidden">
        {mobile.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined} className={mobileItem(isActive(href))}>
            <span className="relative">
              <Icon aria-hidden className="size-5" />
              {href.endsWith('pedidos') && props.waiting > 0 && <Badge className="absolute -top-2 left-3">{props.waiting}</Badge>}
            </span>
            {label === 'Visão geral' ? 'Início' : label.split(' ')[0]}
          </Link>
        ))}
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetTrigger className={mobileItem(false)}>
            <Menu aria-hidden className="size-5" /> Mais
          </SheetTrigger>
          <SheetContent side="left" className="gap-0 overflow-y-auto border-0 bg-brand-950 p-5 text-white">
            <SheetTitle className="sr-only">Menu do painel</SheetTitle>
            <SheetDescription className="sr-only">Todas as áreas da loja</SheetDescription>
            <Content {...props} isActive={isActive} onNavigate={() => setMenu(false)} />
          </SheetContent>
        </Sheet>
      </nav>
    </>
  )
}

const mobileItem = (active: boolean) =>
  cn(
    'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold outline-white focus-visible:outline-2',
    active ? 'text-brand-on-dark' : 'text-brand-100'
  )

function Badge({ children, className }: { children: number; className?: string }) {
  return (
    <span className={cn('grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground', className)}>
      {children}
      <span className="sr-only"> aguardando</span>
    </span>
  )
}

function Content({ store, user, open, waiting, isActive, onNavigate }: Props & { isActive: (href: string) => boolean; onNavigate?: () => void }) {
  const link = 'group flex min-h-12 items-center gap-3 rounded-2xl px-2 font-semibold text-brand-100 outline-white transition-colors hover:text-white focus-visible:outline-2'
  const tile = 'grid size-9 shrink-0 place-items-center rounded-xl transition-colors'
  const idle = 'bg-white/6 group-hover:bg-white/14'
  return (
    <>
      <Link href="/painel" onClick={onNavigate} className="w-fit rounded-xl outline-white focus-visible:outline-2">
        <Logo />
      </Link>
      <div className="mt-7 flex items-center gap-3 rounded-2xl bg-brand-900 p-3">
        <StoreLogo name={store.name} src={store.logoUrl} />
        <div className="min-w-0">
          <strong className="block truncate leading-tight">{store.name}</strong>
          <span className="flex items-center gap-1.5 text-sm text-brand-100">
            <span aria-hidden className={cn('size-2 rounded-full', open ? 'bg-emerald-400' : 'bg-red-400')} />
            {open ? 'Aberta agora' : 'Fechada agora'}
          </span>
        </div>
      </div>
      <nav aria-label="Áreas do painel" className="mt-7 space-y-7">
        {GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => allowed(user, item)) })).filter((group) => group.items.length > 0).map((group) => (
          <div key={group.title}>
            <p className="mb-2 px-2 text-sm text-brand-200">{group.title}</p>
            <div className="space-y-1.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(href)
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(link, active && 'bg-white/10 text-white')}
                >
                  <span className={cn(tile, active ? 'bg-primary text-primary-foreground' : idle)}><Icon aria-hidden className="size-5" /></span>
                  <span className="flex-1">{label}</span>
                  {href.endsWith('pedidos') && waiting > 0 && (
                    <Badge className="mr-1">{waiting}</Badge>
                  )}
                </Link>
              )
            })}
            </div>
          </div>
        ))}
      </nav>
      <div className="mt-auto space-y-1.5 pt-8">
        <p className="px-3 pb-2 text-sm text-brand-100">
          <strong className="block truncate text-white">{user.name}</strong>
          {ROLE_LABELS[user.role]}
        </p>
        <a href="/" target="_blank" rel="noreferrer" className={link}>
          <span className={cn(tile, idle)}><ExternalLink aria-hidden className="size-5" /></span> Ver minha loja
        </a>
        <form action={signOut}>
          <button type="submit" className={cn(link, 'w-full')}>
            <span className={cn(tile, idle)}><LogOut aria-hidden className="size-5" /></span> Sair
          </button>
        </form>
        <DevCredit className="mt-3 ml-3 text-brand-100" />
      </div>
    </>
  )
}
