import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { createDb } from '../src/db/client'

const url = process.env.TEST_DATABASE_URL ?? 'postgres://vaivem:vaivem@localhost:5442/vaivem_test'
// Os testes apagam tudo: nunca rodar fora de um banco de teste.
if (!new URL(url).pathname.endsWith('_test')) throw new Error('banco de teste deve terminar em _test')
export const { db, close } = createDb(url)
export const prepare = () => migrate(db, { migrationsFolder: './drizzle' })
