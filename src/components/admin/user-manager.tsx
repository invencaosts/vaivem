'use client'

import { useState } from 'react'
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { removeTeamUser } from '@/app/s/[slug]/painel/actions'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { PERMISSION_LABELS, ROLE_LABELS, ROLES } from '@/domain/access'
import { cn } from '@/lib/utils'
import { ActionButton } from './confirm-action'
import { PageHeader } from './page-header'
import { buttonClass } from './styles'
import { UserForm, type TeamUser } from './user-form'

const iconButton = 'grid size-11 place-items-center rounded-full outline-ring hover:bg-brand-50 focus-visible:outline-2'
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

export function UserManager({ team, me }: { team: TeamUser[]; me: string }) {
  const [editing, setEditing] = useState<TeamUser | 'new' | null>(null)
  const user = editing === 'new' ? null : editing
  return (
    <>
      <PageHeader title="Usuários" description="Quem entra no painel e o que cada pessoa vê.">
        <button type="button" onClick={() => setEditing('new')} className={buttonClass}><Plus aria-hidden className="mr-2 size-5" /> Novo usuário</button>
      </PageHeader>
      <div className="space-y-8">
        {ROLES.map((role) => ({ role, people: team.filter((u) => u.role === role) })).filter((g) => g.people.length > 0).map(({ role, people }) => (
          <section key={role}>
            <h2 className="mb-3 text-xl font-extrabold">{ROLE_LABELS[role]} <span className="text-muted-foreground">{people.length}</span></h2>
            <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {people.map((u) => (
                <li key={u.id} className="flex flex-col rounded-[28px] bg-white p-5">
                  <div className="flex items-start gap-4">
                    <span aria-hidden className={cn('grid size-14 shrink-0 place-items-center rounded-2xl font-heading text-xl font-extrabold', u.active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{initials(u.name)}</span>
                    <div className="min-w-0 flex-1 pt-1">
                      <h3 className="truncate text-xl leading-tight font-extrabold">{u.name}</h3>
                      <p className="truncate text-muted-foreground">{u.email}</p>
                    </div>
                    {u.id === me && <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-bold text-brand-950">Você</span>}
                    {!u.active && <span className="rounded-full bg-destructive/10 px-3 py-1 text-sm font-bold text-destructive">Bloqueado</span>}
                  </div>
                  <ul aria-label="Acessos" className="mt-4 flex flex-wrap gap-1.5 text-sm font-semibold text-brand-950">
                    {u.role === 'MASTER'
                      ? <li className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1"><ShieldCheck aria-hidden className="size-4" /> Acesso total</li>
                      : u.permissions.map((p) => <li key={p} className="rounded-lg bg-brand-50 px-2.5 py-1">{PERMISSION_LABELS[p].label}</li>)}
                  </ul>
                  <div className="mt-auto flex justify-end pt-3">
                    <button type="button" aria-label={`Editar ${u.name}`} onClick={() => setEditing(u)} className={iconButton}><Pencil className="size-5" /></button>
                    {u.id !== me && (
                      <ActionButton
                        action={removeTeamUser.bind(null, u.id)}
                        confirm={{ title: `Excluir ${u.name}?`, description: 'A pessoa perde o acesso na hora.', confirm: 'Excluir', danger: true }}
                        className={`${iconButton} text-destructive`}
                      >
                        <Trash2 aria-hidden className="size-5" /><span className="sr-only">Excluir {u.name}</span>
                      </ActionButton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {team.length === 1 && (
        <div className="mt-6 flex items-start gap-4 rounded-[28px] bg-brand-950 p-6 text-white">
          <KeyRound aria-hidden className="mt-1 size-7 shrink-0 text-brand-on-dark" />
          <div>
            <h2 className="text-2xl font-extrabold">Cada pessoa com o próprio acesso</h2>
            <p className="mt-1 text-brand-100">Crie um usuário para quem atende e outro para quem entrega. O entregador vê só as entregas.</p>
          </div>
        </div>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[28px] p-6 text-base sm:max-w-xl">
          <DialogTitle className="text-2xl font-extrabold">{user ? 'Editar usuário' : 'Novo usuário'}</DialogTitle>
          <DialogDescription className="sr-only">Dados de acesso e permissões</DialogDescription>
          {editing && <UserForm user={user} self={user?.id === me} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
