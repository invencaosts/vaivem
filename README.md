<p>README.md available in English. <a href="#vaivém---english-version">Go To!</a></p>

<h1 align="center">Vaivém</h1>

<p align="center">
Plataforma de delivery em que cada loja tem o próprio site de pedidos, com cardápio, sacola, acompanhamento e um painel completo para administrar tudo.
</p>

<p align="center">
  <a href="#-tecnologias">Tecnologias</a> |
  <a href="#-projeto">Projeto</a> |
  <a href="#-como-rodar">Como rodar</a> |
  <a href="#-licença">Licença</a>
</p>
<br>

## 🔧 Tecnologias

Este projeto foi desenvolvido com:
- Next.js
- React
- TypeScript
- TailwindCSS
- shadcn/ui
- PostgreSQL
- Drizzle ORM
- Leaflet e OpenStreetMap
- Evolution API (WhatsApp)
- Vitest
- Docker
- pnpm
- Git e GitHub

## 📖 Projeto

O **Vaivém** dá a cada loja um site de delivery com endereço, cor, logo e fotos próprias. Não é um marketplace: o cliente compra direto da loja, que administra tudo em um só painel. Serve para restaurante, mercado, farmácia ou qualquer comércio que entrega.

**Para quem compra**
- Cardápio com busca, promoções, adicionais e sacola com valor mínimo e entrega grátis.
- Entrega ou retirada, com troco e acompanhamento do pedido por etapa.
- Login pelo WhatsApp com código, endereço salvo e repetição do último pedido em um toque.

**Para a loja**
- Dashboard de vendas e pedidos em kanban de arrastar, com aviso sonoro.
- Produtos, categorias, adicionais, promoções e entrada de estoque em lote.
- Bairros atendidos puxados do OpenStreetMap, taxas, horários e formas de pagamento.
- Aparência com prévia ao vivo: a loja escolhe uma cor e o sistema gera os tons com contraste conferido.
- Usuários com permissão por área.

**Para quem entrega**
- Tela feita para o celular, com pedidos para levar, na rua e entregues.
- Melhor rota entre as entregas, pesando tempo de rua e prazo prometido ao cliente.
- Endereço aberto direto no Google Maps ou no Waze.

Os dados de cada loja são separados no banco, e o servidor recalcula preço, promoção e taxa em todo pedido. As decisões visuais estão em [docs/DESIGN.md](docs/DESIGN.md).

## 🚀 Como rodar

```bash
git clone https://github.com/invencaosts/vaivem.git
cd vaivem
```

O passo a passo completo, com requisitos, lojas de exemplo e solução de problemas, está em [COMO_RODAR.md](COMO_RODAR.md).

## 🔐 Licença

Projeto privado, com todos os direitos reservados. Uso, cópia ou distribuição somente com autorização do autor.

---

Desenvolvido por:
- [Guilherme da Invenção](https://github.com/invencaosts)

---

<h1 align="center">Vaivém - English Version</h1>

<p align="center">
Delivery platform where each store gets its own ordering website, with menu, cart, order tracking and a complete admin panel.
</p>

<p align="center">
  <a href="#-technologies">Technologies</a> |
  <a href="#-project">Project</a> |
  <a href="#-getting-started">Getting started</a> |
  <a href="#-license">License</a>
</p>
<br>

## 🔧 Technologies

This project was developed with:
- Next.js
- React
- TypeScript
- TailwindCSS
- shadcn/ui
- PostgreSQL
- Drizzle ORM
- Leaflet and OpenStreetMap
- Evolution API (WhatsApp)
- Vitest
- Docker
- pnpm
- Git and GitHub

## 📖 Project

**Vaivém** gives each store a delivery website with its own address, color, logo and photos. It is not a marketplace: customers buy directly from the store, which manages everything in a single panel. It fits restaurants, grocery stores, pharmacies or any business that delivers.

**For customers**
- Menu with search, promotions, add-ons and a cart that tracks minimum order and free delivery.
- Delivery or pickup, with change for cash and step-by-step order tracking.
- WhatsApp code login, saved address and one-tap reorder.

**For the store**
- Sales dashboard and drag-and-drop kanban for orders, with a sound alert.
- Products, categories, add-ons, promotions and batch stock entry.
- Delivery neighborhoods pulled from OpenStreetMap, fees, opening hours and payment methods.
- Live appearance preview: the store picks one color and the system generates contrast-checked shades.
- Users with per-area permissions.

**For couriers**
- Mobile-first screen with orders to pick up, on the road and delivered.
- Best route across deliveries, weighing street time and the time promised to the customer.
- Addresses open straight in Google Maps or Waze.

Each store's data is isolated in the database, and the server recalculates price, promotion and fee on every order. Visual decisions are documented in [docs/DESIGN.md](docs/DESIGN.md) (in Portuguese).

## 🚀 Getting started

```bash
git clone https://github.com/invencaosts/vaivem.git
cd vaivem
```

The full guide, with requirements, sample stores and troubleshooting, is in [COMO_RODAR.md](COMO_RODAR.md) (in Portuguese).

## 🔐 License

Private project, all rights reserved. Use, copy or distribution only with the author's permission.

---

Developed By:
- [Guilherme da Invenção](https://github.com/invencaosts)
