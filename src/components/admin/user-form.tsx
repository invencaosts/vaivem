'use client'

import { useState } from 'react'
import { saveTeamUser } from '@/app/s/[slug]/painel/actions'
import { PERMISSION_LABELS, PERMISSIONS, ROLE_DEFAULTS, ROLE_LABELS, ROLES, type Permission, type Role } from '@/domain/access'
import { ActionForm, CheckField, TextField } from './form'
import { SelectField } from './select-field'

export interface TeamUser { id: string; name: string; email: string; role: Role; permissions: Permission[]; active: boolean }

export function UserForm({ user, self, onDone }: { user: TeamUser | null; self: boolean; onDone: () => void }) {
  const [role, setRole] = useState<Role>(user?.role ?? 'ATTENDANT')
  const [allowed, setAllowed] = useState<readonly Permission[]>(user && user.role !== 'MASTER' ? user.permissions : ROLE_DEFAULTS[user?.role ?? 'ATTENDANT'])
  return (
    <ActionForm action={async (form) => {
      const result = await saveTeamUser(user?.id ?? null, form)
      if (result.ok) onDone()
      return result
    }} submit={user ? 'Salvar' : 'Criar usuário'} className="space-y-4" buttonClassName="w-full">
      <TextField label="Nome" name="name" required maxLength={80} defaultValue={user?.name} />
      <TextField label="E-mail para entrar" name="email" type="email" required autoComplete="off" defaultValue={user?.email} />
      <TextField
        label={user ? 'Nova senha' : 'Senha'}
        name="password"
        type="password"
        minLength={8}
        required={!user}
        autoComplete="new-password"
        hint={user ? 'Deixe vazio para manter a atual.' : 'Pelo menos 8 caracteres. Passe para a pessoa por um canal seguro.'}
      />
      {/* O próprio master não pode se rebaixar: a loja ficaria sem quem gerencie. */}
      <SelectField
        label="Função" name="role" value={role}
        options={ROLES.filter((r) => !self || r === 'MASTER').map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
        onValueChange={(next) => {
          setRole(next as Role)
          setAllowed(ROLE_DEFAULTS[next as Role])
        }}
      />
      {role === 'MASTER' ? (
        <p className="rounded-2xl bg-brand-50 p-4">Acesso a tudo, inclusive a esta tela de usuários.</p>
      ) : (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">O que pode acessar</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PERMISSIONS.map((p) => (
              <label key={p} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-input px-4 py-2 has-checked:border-brand-strong has-checked:bg-brand-50">
                <input
                  type="checkbox"
                  name="permission"
                  value={p}
                  className="size-5 shrink-0 accent-brand-strong"
                  checked={allowed.includes(p)}
                  onChange={(event) => setAllowed(event.target.checked ? [...allowed, p] : allowed.filter((x) => x !== p))}
                />
                <span><strong className="block">{PERMISSION_LABELS[p].label}</strong><span className="text-sm text-muted-foreground">{PERMISSION_LABELS[p].hint}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {user && (self ? <input type="hidden" name="active" value="on" /> : <CheckField name="active" label="Pode entrar no painel" defaultChecked={user.active} />)}
    </ActionForm>
  )
}
