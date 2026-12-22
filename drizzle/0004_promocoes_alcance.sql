CREATE TYPE "public"."tipo_promocao" AS ENUM('PERCENT', 'AMOUNT', 'PRICE');--> statement-breakpoint
CREATE TYPE "public"."alcance_promocao" AS ENUM('STORE', 'CATEGORIES', 'PRODUCTS');--> statement-breakpoint
CREATE TABLE "promocoes_alvos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"promocao_id" uuid NOT NULL,
	"produto_id" uuid,
	"categoria_id" uuid,
	CONSTRAINT "promocao_alvo_produto" UNIQUE("promocao_id","produto_id"),
	CONSTRAINT "promocao_alvo_categoria" UNIQUE("promocao_id","categoria_id"),
	CONSTRAINT "promocao_alvo_unico" CHECK (num_nonnulls("promocoes_alvos"."produto_id", "promocoes_alvos"."categoria_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "promocoes" DROP CONSTRAINT "promocao_preco_positivo";--> statement-breakpoint
ALTER TABLE "promocoes" DROP CONSTRAINT "promocao_periodo_valido";--> statement-breakpoint
ALTER TABLE "promocoes" DROP CONSTRAINT "promocao_produto_da_loja";
--> statement-breakpoint
DROP INDEX "promocoes_produto";--> statement-breakpoint
ALTER TABLE "promocoes" ALTER COLUMN "produto_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "promocoes" ALTER COLUMN "preco_centavos" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "promocoes" ALTER COLUMN "termina_em" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "endereco" jsonb;--> statement-breakpoint
ALTER TABLE "promocoes" ADD COLUMN "nome" text;--> statement-breakpoint
ALTER TABLE "promocoes" ADD COLUMN "alcance" "alcance_promocao";--> statement-breakpoint
ALTER TABLE "promocoes" ADD COLUMN "tipo" "tipo_promocao";--> statement-breakpoint
ALTER TABLE "promocoes" ADD COLUMN "valor" integer;--> statement-breakpoint
ALTER TABLE "promocoes" ADD COLUMN "criado_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "promocoes_alvos" ADD CONSTRAINT "promocoes_alvos_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promocoes" ADD CONSTRAINT "promocao_loja" UNIQUE("id","loja_id");--> statement-breakpoint
ALTER TABLE "promocoes_alvos" ADD CONSTRAINT "alvo_promocao_da_loja" FOREIGN KEY ("promocao_id","loja_id") REFERENCES "public"."promocoes"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promocoes_alvos" ADD CONSTRAINT "alvo_produto_da_loja" FOREIGN KEY ("produto_id","loja_id") REFERENCES "public"."produtos"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promocoes_alvos" ADD CONSTRAINT "alvo_categoria_da_loja" FOREIGN KEY ("categoria_id","loja_id") REFERENCES "public"."categorias"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Cada promoção antiga valia para um produto, com preço fixo.
DELETE FROM "promocoes" WHERE "preco_centavos" <= 0;--> statement-breakpoint
UPDATE "promocoes" p SET "nome" = left(pr."nome", 60), "alcance" = 'PRODUCTS', "tipo" = 'PRICE', "valor" = p."preco_centavos" FROM "produtos" pr WHERE pr."id" = p."produto_id";--> statement-breakpoint
INSERT INTO "promocoes_alvos" ("loja_id", "promocao_id", "produto_id") SELECT "loja_id", "id", "produto_id" FROM "promocoes";--> statement-breakpoint
ALTER TABLE "promocoes" ALTER COLUMN "nome" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "promocoes" ALTER COLUMN "alcance" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "promocoes" ALTER COLUMN "tipo" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "promocoes" ALTER COLUMN "valor" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "promocoes_loja" ON "promocoes" USING btree ("loja_id","ativo");--> statement-breakpoint
ALTER TABLE "promocoes" ADD CONSTRAINT "promocao_valor_valido" CHECK ("promocoes"."valor" > 0 and ("promocoes"."tipo" <> 'PERCENT' or "promocoes"."valor" < 100));--> statement-breakpoint
ALTER TABLE "promocoes" ADD CONSTRAINT "promocao_periodo_valido" CHECK ("promocoes"."termina_em" is null or "promocoes"."termina_em" > "promocoes"."inicia_em");