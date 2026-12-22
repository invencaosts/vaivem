/** Quem acessa o quê no painel. O master tem tudo e é o único que gerencia usuários. */
export const ROLES = ['MASTER', 'ADMIN', 'ATTENDANT', 'COURIER'] as const
export type Role = (typeof ROLES)[number]
export const ROLE_LABELS: Record<Role, string> = {
  MASTER: 'Administrador master',
  ADMIN: 'Administrador',
  ATTENDANT: 'Atendente',
  COURIER: 'Entregador',
}

export const PERMISSIONS = ['dashboard', 'orders', 'deliveries', 'catalog', 'delivery', 'site', 'whatsapp'] as const
export type Permission = (typeof PERMISSIONS)[number]
export const PERMISSION_LABELS: Record<Permission, { label: string; hint: string }> = {
  dashboard: { label: 'Visão geral', hint: 'Vendas, valores e gráficos' },
  orders: { label: 'Pedidos', hint: 'Kanban, aceitar, cancelar e pausar a loja' },
  deliveries: { label: 'Entregas', hint: 'Tela do entregador, com rota e confirmação' },
  catalog: { label: 'Cardápio', hint: 'Produtos, preços e categorias' },
  delivery: { label: 'Entrega e pagamento', hint: 'Taxas, bairros, horários e formas de pagamento' },
  site: { label: 'Meu site', hint: 'Cor, logo, capa e textos' },
  whatsapp: { label: 'WhatsApp', hint: 'Conectar o número que envia os códigos' },
}
/** Sugestão inicial de cada função; o master ajusta por pessoa. */
export const ROLE_DEFAULTS: Record<Role, readonly Permission[]> = {
  MASTER: PERMISSIONS,
  ADMIN: ['dashboard', 'orders', 'catalog', 'delivery', 'site', 'whatsapp'],
  ATTENDANT: ['orders', 'whatsapp'],
  COURIER: ['deliveries'],
}

export interface Access {
  role: Role
  permissions: readonly Permission[]
}
export const can = (user: Access, permission: Permission) =>
  user.role === 'MASTER' || user.permissions.includes(permission)

const HOMES: Record<Permission, string> = {
  dashboard: '/painel',
  orders: '/painel/pedidos',
  deliveries: '/painel/entregas',
  catalog: '/painel/produtos',
  delivery: '/painel/entrega',
  site: '/painel/aparencia',
  whatsapp: '/painel/whatsapp',
}
/** Primeira tela que a pessoa pode abrir. */
export const homeFor = (user: Access) =>
  HOMES[PERMISSIONS.find((permission) => can(user, permission)) ?? 'dashboard']
