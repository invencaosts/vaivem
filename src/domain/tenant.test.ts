import { expect, it } from 'vitest'
import { slugFromHost } from './tenant'

it('descobre a loja pelo subdomínio', () => {
  expect(slugFromHost('brasa.exemplo.com', 'exemplo.com')).toBe('brasa')
  expect(slugFromHost('folha-viva.localhost:3000', 'localhost')).toBe('folha-viva')
  for (const host of ['exemplo.com', 'www.exemplo.com', 'a.b.exemplo.com', 'malexemplo.com', null]) {
    expect(slugFromHost(host, 'exemplo.com')).toBeNull()
  }
})

