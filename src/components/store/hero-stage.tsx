'use client'

import Image from 'next/image'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowDown, Pause, Plus } from 'lucide-react'
import { formatBRL } from '@/domain/money'
import { useCart } from '@/lib/cart'
import { flyToBag } from '@/lib/fly'
import { openProduct } from '@/lib/open-product'
import { cn } from '@/lib/utils'
import type { MenuProduct } from '@/server/storefront'

interface Props { slug: string; coverUrl: string | null; title: string; tagline: string | null; dishes: MenuProduct[]; children: ReactNode }

/**
 * Capa da loja. Cada prato é um botão redondo; ao tocar, a foto dele se abre a partir do próprio botão e toma a tela.
 * Passa sozinha uma vez e para. Quem pediu menos movimento no sistema só vê a troca ao tocar.
 */
export function HeroStage({ slug, coverUrl, title, tagline, dishes, children }: Props) {
  const cart = useCart(slug)
  const section = useRef<HTMLElement>(null)
  const plates = useRef<(HTMLButtonElement | null)[]>([])
  const [{ current, previous, x, y }, setStage] = useState({ current: 0, previous: -1, x: 50, y: 50 })
  const [playing, setPlaying] = useState(true)
  const slides = [coverUrl, ...dishes.map((d) => d.imageUrl)]
  const dish = current > 0 ? dishes[current - 1] : null

  function show(index: number) {
    if (index === current) return
    const area = section.current?.getBoundingClientRect()
    const plate = plates.current[index]?.getBoundingClientRect()
    setStage({
      current: index,
      previous: current,
      x: area && plate ? ((plate.left + plate.width / 2 - area.left) / area.width) * 100 : 50,
      y: area && plate ? ((plate.top + plate.height / 2 - area.top) / area.height) * 100 : 50,
    })
  }

  return (
    <section
      ref={section}
      className="relative isolate flex min-h-[640px] flex-col justify-between overflow-hidden rounded-b-[36px] bg-brand-950 text-white md:m-3 md:min-h-[min(780px,calc(100dvh-1.5rem))] md:rounded-[36px]"
    >
      {slides.map((src, index) => src && (
        <div
          key={index}
          style={index === current ? ({ '--x': `${x}%`, '--y': `${y}%` } as CSSProperties) : undefined}
          className={cn(
            'absolute inset-0 overflow-hidden',
            index === current ? cn('-z-20', previous >= 0 && 'motion-safe:animate-[abrir_.95s_cubic-bezier(.7,0,.2,1)]') : index === previous ? '-z-30' : 'invisible -z-40'
          )}
        >
          <Image src={src} alt="" fill preload={index === 0} sizes="100vw" className={cn('object-cover', index === current && 'motion-safe:animate-[respirar_14s_ease-out_both]')} />
        </div>
      ))}
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-brand-950 via-brand-950/60 to-brand-950/10 md:bg-linear-to-tr md:via-brand-950/55 md:to-transparent" />
      {children}

      <div className="flex flex-col gap-7 p-5 pb-8 md:flex-row md:items-end md:justify-between md:p-12">
        <div key={current} className="max-w-3xl motion-safe:animate-[subir_.7s_cubic-bezier(.2,.8,.2,1)_both]">
          {dish ? (
            <>
              <h1 className="sr-only">{title}</h1>
              <p className="font-heading text-[52px] leading-[.92] font-extrabold tracking-tight text-balance md:text-8xl">{dish.name}</p>
              {dish.description && <p className="mt-4 text-lg md:text-xl">{dish.description}</p>}
              <button
                type="button"
                onClick={() => {
                  setPlaying(false)
                  if (dish.groups.length > 0) return openProduct(dish.slug)
                  cart.add(dish.id)
                  flyToBag(plates.current[current])
                }}
                disabled={dish.groups.length === 0 && cart.countOf(dish.id) >= Math.min(99, dish.stock ?? 99)}
                className="mt-6 inline-flex h-14 items-center gap-4 rounded-full bg-primary pr-7 pl-2 text-lg font-bold text-primary-foreground outline-offset-2 outline-white transition-transform focus-visible:outline-2 active:scale-95 disabled:opacity-60"
              >
                <span className="grid size-11 place-items-center rounded-full bg-primary-foreground text-primary"><Plus aria-hidden className="size-6" /></span>
                <span>Quero esse</span>
                <span className="whitespace-nowrap">{formatBRL(dish.priceCents)}</span>
              </button>
            </>
          ) : (
            <>
              <h1 className="text-[52px] leading-[.92] font-extrabold tracking-tight text-balance md:text-8xl">{title}</h1>
              {tagline && <p className="mt-4 text-lg md:text-xl">{tagline}</p>}
              <a href="#cardapio" className="mt-6 inline-flex h-14 items-center gap-3 rounded-full bg-primary px-8 text-lg font-bold text-primary-foreground outline-offset-2 outline-white focus-visible:outline-2">
                Ver cardápio <ArrowDown aria-hidden className="size-5" />
              </a>
            </>
          )}
        </div>
        {dishes.length > 0 && (
          <div role="group" aria-label="Destaques" className="flex shrink-0 items-center gap-3 md:gap-4">
            {slides.map((src, index) => src && (
              <button
                key={index}
                ref={(element) => { plates.current[index] = element }}
                type="button"
                aria-label={index === 0 ? 'Capa da loja' : dishes[index - 1].name}
                aria-pressed={index === current}
                onClick={() => {
                  setPlaying(false)
                  show(index)
                }}
                className={cn('relative size-13 shrink-0 rounded-full p-1 outline-offset-2 outline-white transition-transform duration-300 focus-visible:outline-2 md:size-20', index === current ? 'scale-110' : 'opacity-80 hover:scale-105 hover:opacity-100')}
              >
                <span className="relative block size-full overflow-hidden rounded-full"><Image src={src} alt="" fill sizes="80px" className="object-cover" /></span>
                <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 -rotate-90 fill-none">
                  <circle cx="50" cy="50" r="47" strokeWidth="5" className="stroke-white/35" />
                  {index === current && (
                    <circle
                      key={`${current}-${playing}`} cx="50" cy="50" r="47" strokeWidth="5" pathLength={100} strokeDasharray="100"
                      className={cn('stroke-white', playing && 'motion-safe:animate-[volta_5s_linear_both]')}
                      onAnimationEnd={() => {
                        // Deu a volta: retorna para a capa e fica quieta.
                        const next = slides.findIndex((s, i) => s && i > current)
                        if (next < 0) setPlaying(false)
                        show(next < 0 ? slides.findIndex(Boolean) : next)
                      }}
                    />
                  )}
                </svg>
              </button>
            ))}
            {playing && (
              <button type="button" aria-label="Parar a troca automática" onClick={() => setPlaying(false)} className="grid size-11 place-items-center rounded-full outline-white hover:bg-white/15 focus-visible:outline-2 motion-reduce:hidden">
                <Pause className="size-5" />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
