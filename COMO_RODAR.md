# Como rodar o Vaivém

## O que vai rodar

| Parte | O que é | Onde roda | Porta |
| --- | --- | --- | --- |
| Vaivém (Next.js) | Site das lojas, painel e servidor | Node | 3000 |
| `postgres` | Banco de dados | Docker | 5441 |
| `postgres-test` | Banco dos testes, apagado ao desligar | Docker | 5442 |
| `evolution` | Conexão com o WhatsApp das lojas | Docker | 8085 |

## Requisitos

- Git
- Node.js 24 ou superior
- pnpm 11 (`corepack enable` instala a versão certa)
- Docker com Compose
- OpenSSL, para gerar a chave do WhatsApp

## Primeira vez

1. Baixe o projeto e instale as dependências:

   ```bash
   git clone https://github.com/invencaosts/vaivem.git
   cd vaivem
   pnpm install
   ```

2. Crie o `.env` e gere a chave da Evolution. Sem ela, o Docker não sobe:

   ```bash
   cp .env.example .env
   sed -i "s/^EVOLUTION_API_KEY=.*/EVOLUTION_API_KEY=$(openssl rand -hex 24)/" .env
   ```

   No macOS, use `sed -i ''` no lugar de `sed -i`.

3. Suba os serviços, crie as tabelas e as lojas de exemplo:

   ```bash
   pnpm db:up
   pnpm db:migrate
   pnpm db:seed
   pnpm db:demo
   ```

4. Gere a versão final e inicie:

   ```bash
   pnpm build
   pnpm start
   ```

Para programar, troque o passo 4 por `pnpm dev`, que atualiza a tela a cada mudança.

## Nas próximas vezes

```bash
pnpm db:up
pnpm start
```

Se baixou código novo, rode antes `pnpm install`, `pnpm db:migrate` e `pnpm build`.

## Endereços e acessos

| Loja | Site | Painel |
| --- | --- | --- |
| Folha Viva | http://folhaviva.localhost:3000 | http://folhaviva.localhost:3000/painel |
| Brasa Burger | http://brasa.localhost:3000 | http://brasa.localhost:3000/painel |

| Acesso | E-mail | Senha |
| --- | --- | --- |
| Administrador | `demo@vaivem.test` | `vaivem-demo` |
| Entregador | `beto@vaivem.test` | `vaivem-demo` |
| Entregadora | `lia@vaivem.test` | `vaivem-demo` |

São contas só para teste, iguais nas duas lojas. Apague todas antes de usar de verdade.

## Dados de exemplo

| Comando | O que faz |
| --- | --- |
| `pnpm db:seed` | Recria as duas lojas de exemplo, já com vendas e adicionais. **Apaga os pedidos e as mudanças feitas nelas.** |
| `pnpm db:history` | Acrescenta 60 dias de vendas fictícias, se a loja ainda não tiver |
| `pnpm db:demo` | Acrescenta entregas em andamento, dois entregadores e, se faltarem, adicionais |

Todos só funcionam em banco local. Nomes de clientes fictícios levam "(exemplo)", e os telefones são inventados: não envie mensagem para eles.

## Conectar o WhatsApp

O número da loja envia o código de acesso ao cliente.

1. Entre no painel e abra **WhatsApp**.
2. No celular da loja, abra **WhatsApp > Aparelhos conectados > Conectar um aparelho**.
3. Leia o QR code da tela.

A conexão usa a Evolution API, que não é oficial, e o WhatsApp pode bloquear o número. Use um número só da loja.

## Configuração (`.env`)

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | Endereço do banco |
| `ROOT_DOMAIN` | Domínio da plataforma. Cada loja abre em `<loja>.<ROOT_DOMAIN>` |
| `UPLOAD_DIR` | Pasta das fotos enviadas. Em produção, use um disco persistente |
| `EVOLUTION_URL` e `EVOLUTION_API_KEY` | Conexão com o WhatsApp |
| `NOMINATIM_URL` e `OSRM_URL` | Serviços da rota do entregador. Vazios usam os servidores públicos |

Os servidores públicos de mapa servem para teste e pouco volume. Em produção, use servidores próprios ou contratados. Eles recebem só endereço e coordenadas, nunca nome, telefone ou itens.

## Conferir o código

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` precisa do Docker ligado, porque parte dos testes usa o banco da porta 5442.

## Se algo der errado

- **`defina EVOLUTION_API_KEY no .env`:** faltou o passo 2 da primeira vez.
- **Porta 3000 ocupada:** rode `pnpm start -p 3001` e troque a porta nos endereços.
- **O endereço `.localhost` não abre:** use Chrome, Edge ou Firefox. Se ainda falhar, acrescente `127.0.0.1 folhaviva.localhost brasa.localhost` ao arquivo de hosts do sistema.
- **Página com erro depois de reiniciar o computador:** o Docker não liga os serviços sozinho. Rode `pnpm db:up`.
- **Não abre no celular:** os endereços `.localhost` só funcionam no próprio computador. A localização do entregador também exige HTTPS fora dele.
- **Não há conexão com o banco:** confira com `docker compose ps` se o `postgres` está `healthy`.
