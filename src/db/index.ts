import 'server-only'
import { createDb, type Db } from './client'

const cache = globalThis as unknown as { vaivemDb?: Db }

/** Conexão sob demanda: o build não precisa de banco. Reaproveitada no hot reload. */
export function getDb(): Db {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não configurada. Copie .env.example para .env.')
  return (cache.vaivemDb ??= createDb(url).db)
}
