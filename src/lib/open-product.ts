/** Abre o produto por cima do cardápio. O endereço muda, então o "voltar" do celular fecha a janela. */
export function openProduct(slug: string) {
  window.history.pushState({ sheet: true }, '', `/?item=${encodeURIComponent(slug)}`)
}

export function closeProduct() {
  if ((window.history.state as { sheet?: boolean } | null)?.sheet) window.history.back()
  else window.history.replaceState(null, '', '/')
}
