CREATE TYPE "public"."tipo_entrega" AS ENUM('DELIVERY', 'PICKUP');--> statement-breakpoint
CREATE TYPE "public"."status_pedido" AS ENUM('PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."metodo_pagamento" AS ENUM('CASH', 'PIX', 'DEBIT_CARD', 'CREDIT_CARD');--> statement-breakpoint
CREATE TYPE "public"."status_pagamento" AS ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "horarios_funcionamento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"dia_semana" smallint NOT NULL,
	"abre_em" time NOT NULL,
	"fecha_em" time NOT NULL,
	CONSTRAINT "horario_dia_valido" CHECK ("horarios_funcionamento"."dia_semana" between 0 and 6),
	CONSTRAINT "horario_ordem_valida" CHECK ("horarios_funcionamento"."fecha_em" > "horarios_funcionamento"."abre_em")
);
--> statement-breakpoint
CREATE TABLE "categorias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"slug" text NOT NULL,
	"posicao" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "categoria_slug" UNIQUE("loja_id","slug"),
	CONSTRAINT "categoria_loja" UNIQUE("id","loja_id")
);
--> statement-breakpoint
CREATE TABLE "regioes_entrega" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"cidade" text NOT NULL,
	"estado" text NOT NULL,
	"taxa_centavos" integer NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "regiao_taxa_positiva" CHECK ("regioes_entrega"."taxa_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "historico_pedido" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"pedido_id" uuid NOT NULL,
	"de" "status_pedido",
	"para" "status_pedido" NOT NULL,
	"motivo" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "itens_pedido" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"pedido_id" uuid NOT NULL,
	"produto_id" uuid NOT NULL,
	"nome_produto" text NOT NULL,
	"quantidade" integer NOT NULL,
	"preco_unitario_centavos" integer NOT NULL,
	"total_centavos" integer NOT NULL,
	"baixou_estoque" boolean DEFAULT false NOT NULL,
	"observacoes" text,
	CONSTRAINT "item_quantidade_positiva" CHECK ("itens_pedido"."quantidade" > 0)
);
--> statement-breakpoint
CREATE TABLE "pedidos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"codigo_rastreio" text NOT NULL,
	"chave_idempotencia" uuid NOT NULL,
	"status" "status_pedido" DEFAULT 'PENDING' NOT NULL,
	"status_pagamento" "status_pagamento" DEFAULT 'PENDING' NOT NULL,
	"metodo_pagamento" "metodo_pagamento" NOT NULL,
	"tipo_entrega" "tipo_entrega" NOT NULL,
	"nome_cliente" text NOT NULL,
	"telefone_cliente" text NOT NULL,
	"endereco" jsonb,
	"nome_regiao" text,
	"observacoes" text,
	"subtotal_centavos" integer NOT NULL,
	"desconto_centavos" integer NOT NULL,
	"taxa_entrega_centavos" integer NOT NULL,
	"total_centavos" integer NOT NULL,
	"troco_para_centavos" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pedidos_codigo_rastreio_unique" UNIQUE("codigo_rastreio"),
	CONSTRAINT "pedido_numero" UNIQUE("loja_id","numero"),
	CONSTRAINT "pedido_idempotencia" UNIQUE("loja_id","chave_idempotencia"),
	CONSTRAINT "pedido_loja" UNIQUE("id","loja_id"),
	CONSTRAINT "pedido_total_confere" CHECK ("pedidos"."total_centavos" = "pedidos"."subtotal_centavos" - "pedidos"."desconto_centavos" + "pedidos"."taxa_entrega_centavos")
);
--> statement-breakpoint
CREATE TABLE "produtos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"categoria_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"slug" text NOT NULL,
	"descricao" text,
	"url_imagem" text,
	"preco_centavos" integer NOT NULL,
	"estoque" integer,
	"ativo" boolean DEFAULT true NOT NULL,
	"posicao" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "produto_slug" UNIQUE("loja_id","slug"),
	CONSTRAINT "produto_loja" UNIQUE("id","loja_id"),
	CONSTRAINT "produto_preco_positivo" CHECK ("produtos"."preco_centavos" >= 0),
	CONSTRAINT "produto_estoque_positivo" CHECK ("produtos"."estoque" is null or "produtos"."estoque" >= 0)
);
--> statement-breakpoint
CREATE TABLE "promocoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"produto_id" uuid NOT NULL,
	"preco_centavos" integer NOT NULL,
	"inicia_em" timestamp with time zone NOT NULL,
	"termina_em" timestamp with time zone NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "promocao_periodo_valido" CHECK ("promocoes"."termina_em" > "promocoes"."inicia_em"),
	CONSTRAINT "promocao_preco_positivo" CHECK ("promocoes"."preco_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "lojas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"nome" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"cor_marca" text DEFAULT '#0f7a45' NOT NULL,
	"url_capa" text,
	"chamada" text,
	"subtitulo" text,
	"prazo_entrega" text,
	"ultimo_pedido" integer DEFAULT 0 NOT NULL,
	"telefone" text,
	"url_logo" text,
	"linha_endereco" text,
	"fuso_horario" text DEFAULT 'America/Maceio' NOT NULL,
	"aceitando_pedidos" boolean DEFAULT true NOT NULL,
	"pedido_minimo_centavos" integer DEFAULT 0 NOT NULL,
	"taxa_entrega_centavos" integer DEFAULT 0 NOT NULL,
	"entrega_gratis_a_partir_centavos" integer,
	"tipos_entrega" jsonb DEFAULT '["DELIVERY","PICKUP"]'::jsonb NOT NULL,
	"metodos_pagamento" jsonb DEFAULT '["PIX","CASH"]'::jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lojas_slug_unique" UNIQUE("slug"),
	CONSTRAINT "loja_slug_valido" CHECK ("lojas"."slug" ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
	CONSTRAINT "loja_cor_valida" CHECK ("lojas"."cor_marca" ~ '^#[0-9a-fA-F]{6}$'),
	CONSTRAINT "loja_valores_positivos" CHECK ("lojas"."pedido_minimo_centavos" >= 0 and "lojas"."taxa_entrega_centavos" >= 0)
);
--> statement-breakpoint
ALTER TABLE "horarios_funcionamento" ADD CONSTRAINT "horarios_funcionamento_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regioes_entrega" ADD CONSTRAINT "regioes_entrega_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historico_pedido" ADD CONSTRAINT "historico_pedido_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historico_pedido" ADD CONSTRAINT "historico_pedido_da_loja" FOREIGN KEY ("pedido_id","loja_id") REFERENCES "public"."pedidos"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itens_pedido" ADD CONSTRAINT "itens_pedido_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itens_pedido" ADD CONSTRAINT "item_pedido_da_loja" FOREIGN KEY ("pedido_id","loja_id") REFERENCES "public"."pedidos"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itens_pedido" ADD CONSTRAINT "item_produto_da_loja" FOREIGN KEY ("produto_id","loja_id") REFERENCES "public"."produtos"("id","loja_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produtos" ADD CONSTRAINT "produto_categoria_da_loja" FOREIGN KEY ("categoria_id","loja_id") REFERENCES "public"."categorias"("id","loja_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promocoes" ADD CONSTRAINT "promocoes_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promocoes" ADD CONSTRAINT "promocao_produto_da_loja" FOREIGN KEY ("produto_id","loja_id") REFERENCES "public"."produtos"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "horarios_loja" ON "horarios_funcionamento" USING btree ("loja_id");--> statement-breakpoint
CREATE UNIQUE INDEX "regiao_unica" ON "regioes_entrega" USING btree ("loja_id",lower("nome"),lower("cidade"),"estado");--> statement-breakpoint
CREATE INDEX "historico_pedido_pedido" ON "historico_pedido" USING btree ("pedido_id");--> statement-breakpoint
CREATE INDEX "itens_pedido_pedido" ON "itens_pedido" USING btree ("pedido_id");--> statement-breakpoint
CREATE INDEX "pedidos_status_data" ON "pedidos" USING btree ("loja_id","status","criado_em");--> statement-breakpoint
CREATE INDEX "pedidos_telefone" ON "pedidos" USING btree ("loja_id","telefone_cliente");--> statement-breakpoint
CREATE INDEX "produtos_categoria" ON "produtos" USING btree ("categoria_id");--> statement-breakpoint
CREATE INDEX "promocoes_produto" ON "promocoes" USING btree ("produto_id");