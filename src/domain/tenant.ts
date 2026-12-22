export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/
export const RESERVED_SLUGS = ['www', 'app', 'api', 'admin', 'painel', 'mail', 'static']

/** `brasa.exemplo.com` vira `brasa`; domínio raiz, reservado ou inválido vira null. */
export function slugFromHost(host: string | null, rootDomain: string): string | null {
  const name = (host ?? '').split(':')[0].toLowerCase()
  const suffix = `.${rootDomain.toLowerCase()}`
  if (!name.endsWith(suffix)) return null
  const slug = name.slice(0, -suffix.length)
  return SLUG_PATTERN.test(slug) && !RESERVED_SLUGS.includes(slug) ? slug : null
}
