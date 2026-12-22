import { NextResponse, type NextRequest } from 'next/server'
import { slugFromHost } from './domain/tenant'

const ROOT_DOMAIN = process.env.ROOT_DOMAIN ?? 'localhost'

/** Cada loja tem seu subdomínio; por dentro, todas usam as rotas em /s/[slug]. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  // Rota interna: só o rewrite abaixo pode chegar nela.
  if (pathname === '/s' || pathname.startsWith('/s/')) return new NextResponse(null, { status: 404 })

  const slug = slugFromHost(request.headers.get('host'), ROOT_DOMAIN)
  if (!slug) return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = `/s/${slug}${pathname === '/' ? '' : pathname}`
  return NextResponse.rewrite(url)
}

export const config = { matcher: ['/((?!_next/|demo/|arquivos/|icon.svg).*)'] }
