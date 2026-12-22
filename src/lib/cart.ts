'use client'

import { useMemo, useSyncExternalStore } from 'react'

export interface CartItem {
  productId: string
  quantity: number
  notes: string
  /** Ids dos adicionais. Sacolas salvas antes deles existirem não têm o campo. */
  options?: string[]
}
export interface RecentOrder {
  code: string
  number: number
  at: string
  items: CartItem[]
  /** Só em pedidos feitos sem entrar, para oferecer o cadastro depois. */
  phone?: string
}

const EVENT = 'loja:storage'
const memory = new Map<string, string>()

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? '[]'
  } catch {
    return memory.get(key) ?? '[]'
  }
}
function write(key: string, value: unknown) {
  const text = JSON.stringify(value)
  memory.set(key, text)
  try {
    localStorage.setItem(key, text)
  } catch {
    // Navegação privada pode bloquear: a sacola segue valendo nesta aba.
  }
  window.dispatchEvent(new Event(EVENT))
}
function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(EVENT, callback)
    window.removeEventListener('storage', callback)
  }
}
function parse<T>(text: string): T[] {
  try {
    const value: unknown = JSON.parse(text)
    return Array.isArray(value) ? (value as T[]) : []
  } catch {
    return []
  }
}
function useList<T>(key: string): T[] {
  const text = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => '[]'
  )
  return useMemo(() => parse<T>(text), [text])
}

const MAX = 99

export function useCart(slug: string) {
  const key = `sacola:${slug}`
  const items = useList<CartItem>(key)
  const current = () => parse<CartItem>(read(key))
  return {
    items,
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    /** Mesmo produto com observação ou adicionais diferentes vira outra linha. */
    add(productId: string, quantity = 1, notes = '', options: string[] = []) {
      const list = current()
      const same = [...options].sort().join()
      const found = list.find((i) => i.productId === productId && i.notes === notes && [...(i.options ?? [])].sort().join() === same)
      if (found) found.quantity = Math.min(MAX, found.quantity + quantity)
      else list.push({ productId, quantity, notes, options })
      write(key, list)
    },
    countOf: (productId: string) => items.filter((i) => i.productId === productId).reduce((sum, i) => sum + i.quantity, 0),
    /** Tira um, começando pela linha adicionada por último. */
    removeOne(productId: string) {
      const list = current()
      const index = list.findLastIndex((i) => i.productId === productId)
      if (index < 0) return
      if (list[index].quantity > 1) list[index].quantity -= 1
      else list.splice(index, 1)
      write(key, list)
    },
    setQuantity(index: number, quantity: number) {
      const list = current()
      if (!list[index]) return
      if (quantity <= 0) list.splice(index, 1)
      else list[index].quantity = Math.min(MAX, quantity)
      write(key, list)
    },
    replace: (list: CartItem[]) => write(key, list),
    clear: () => write(key, []),
  }
}

export function useRecentOrders(slug: string) {
  const key = `pedidos:${slug}`
  const orders = useList<RecentOrder>(key)
  return {
    orders,
    remember: (order: RecentOrder) =>
      write(key, [order, ...parse<RecentOrder>(read(key))].slice(0, 10)),
  }
}
