'use client'

import { useRouter } from 'next/navigation'
import type { MenuProduct } from '@/server/storefront'
import { ProductOptions } from './product-options'

/** Na página própria do produto, adicionar leva de volta ao cardápio. */
export function AddToCart({ slug, product }: { slug: string; product: MenuProduct }) {
  const router = useRouter()
  return <ProductOptions slug={slug} product={product} onAdded={() => router.push('/')} className="mt-6" />
}
