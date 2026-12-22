import 'server-only'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { stores } from '@/db/schema'
import { getConnectedPhone, getState } from './evolution'

type Store = Pick<typeof stores.$inferSelect, 'id' | 'whatsappPhone' | 'whatsappOnline'>

/** Pergunta à Evolution e guarda o resultado na loja, que é o que a sacola consulta. */
export async function syncWhatsapp(store: Store) {
  const state = await getState(store.id)
  const online = state === 'open'
  const phone = online ? ((await getConnectedPhone(store.id)) ?? store.whatsappPhone) : store.whatsappPhone
  if (online !== store.whatsappOnline || phone !== store.whatsappPhone) {
    await getDb()
      .update(stores)
      .set({
        whatsappOnline: online,
        whatsappPhone: phone,
        // Reconectar o mesmo número não zera o tempo de uso; número diferente começa do zero.
        ...(phone !== store.whatsappPhone && { whatsappSince: new Date() }),
      })
      .where(eq(stores.id, store.id))
  }
  return { state, online, phone }
}
