import { TimeField } from '@/components/admin/time-field'
import { eq } from 'drizzle-orm'
import { ActionForm, CheckField } from '@/components/admin/form'
import { PageHeader } from '@/components/admin/page-header'
import { getDb } from '@/db'
import { businessHours } from '@/db/schema'
import { fromIntervals } from '@/domain/hours-form'
import { requireAdmin } from '@/server/auth'
import { saveHours } from '../../actions'

const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export default async function HoursPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'delivery')
  const week = fromIntervals(await getDb().select().from(businessHours).where(eq(businessHours.storeId, store.id)))
  return (
    <>
      <PageHeader title="Horários" description="Fora do horário, o cliente vê o cardápio mas não consegue pedir." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ActionForm action={saveHours} submit="Salvar horários" className="grid gap-3 rounded-[28px] bg-white p-6" buttonClassName="sm:justify-self-end">
          {DAYS.map((name, day) => (
            <div key={name} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_9rem_9rem]">
              <div className="col-span-2 sm:col-span-1"><CheckField label={name} name={`open-${day}`} defaultChecked={week[day] !== null} /></div>
              {(['from', 'to'] as const).map((side) => (
                <TimeField key={side} name={`${side}-${day}`} label={`${name}, ${side === 'from' ? 'abre' : 'fecha'}`} defaultValue={(side === 'from' ? week[day]?.opensAt : week[day]?.closesAt) ?? (side === 'from' ? '18:00' : '23:00')} />
              ))}
            </div>
          ))}
        </ActionForm>
        <aside className="rounded-[28px] bg-brand-950 p-6 text-white">
          <h2 className="text-2xl font-extrabold">Bom saber</h2>
          <ul className="mt-3 space-y-3 text-brand-100">
            <li>Fecha depois da meia-noite? Coloque a hora normal, como 18:00 às 02:00.</li>
            <li>Sem nenhum dia marcado, a loja fica sempre aberta.</li>
            <li>Para uma pausa rápida, desligue “Recebendo pedidos” na Visão geral.</li>
          </ul>
        </aside>
      </div>
    </>
  )
}
