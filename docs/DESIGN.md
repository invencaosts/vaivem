# Design: Imersivo

A foto da loja abre a tela, a cor da marca ocupa campos grandes e cada tela do painel tem um protagonista.

- **Cor:** a loja escolhe uma. `src/lib/color.ts` gera dez tons da mesma família em OKLCH, além de texto, bordas e fundos levemente tingidos. Fundos escuros usam `brand-950`, nunca um tom fixo. Os testes conferem contraste com dez marcas, incluindo amarelo, preto e branco.
- **Tokens:** `primary` é a cor escolhida; `brand-strong` é a marca legível sobre claro; `brand-on-dark`, sobre escuro.
- **Fonte:** Gabarito nos títulos e números, Figtree no texto.
- **Forma:** blocos com 28px de raio, capas com 36px, botões em pílula.
- **Loja:** capa cheia, promoção em campo de cor, mais pedidos com foto, categorias fixas, rodapé escuro e menu flutuante.
- **Painel:** menu escuro no tom da marca, dashboard com vendas em destaque, pedidos em kanban de arrastar, só para a frente (novos ganham a cor cheia), produtos por foto e prévia ao vivo do site.
- **Gráficos:** uma série por gráfico, em uma cor, com valor ao passar o mouse ou focar.
- **Toque:** alvos com pelo menos 44px.
- **Controles próprios:** cor, listas, busca, data e hora não usam o seletor do navegador. Confirmações são sempre `confirmModal`.
- **Cadastros curtos** (produto, usuário, categoria, promoção, entrada de estoque) abrem em janela, sem trocar de tela.
- **Logo:** "ida e volta", o V que vai e o V invertido que volta. As outras ideias estão em `logo-ideias.png`.
- **Capa em palco:** cada destaque é um prato redondo; ao tocar, a foto dele se abre em círculo a partir do botão. Passa sozinha uma volta e para.
- **Movimento com função:** a foto voa até a sacola, e a motinho anda até o pedido mínimo e a entrega grátis. Tudo respeita "reduzir movimento".
- **Produto em janela** sobre o cardápio, com endereço próprio (`/?item=`), para o "voltar" do celular só fechar a janela.
