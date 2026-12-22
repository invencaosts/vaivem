CREATE TABLE "grupos_adicionais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"minimo" integer DEFAULT 0 NOT NULL,
	"maximo" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grupo_adicional_loja" UNIQUE("id","loja_id"),
	CONSTRAINT "grupo_adicional_limites" CHECK ("grupos_adicionais"."minimo" >= 0 and "grupos_adicionais"."maximo" >= 1 and "grupos_adicionais"."maximo" >= "grupos_adicionais"."minimo")
);
--> statement-breakpoint
CREATE TABLE "adicionais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"grupo_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"preco_centavos" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"posicao" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "adicional_preco_positivo" CHECK ("adicionais"."preco_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "produtos_grupos_adicionais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"produto_id" uuid NOT NULL,
	"grupo_id" uuid NOT NULL,
	CONSTRAINT "produto_grupo_adicional" UNIQUE("produto_id","grupo_id")
);
--> statement-breakpoint
ALTER TABLE "itens_pedido" ADD COLUMN "adicionais" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "grupos_adicionais" ADD CONSTRAINT "grupos_adicionais_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adicionais" ADD CONSTRAINT "adicionais_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adicionais" ADD CONSTRAINT "adicional_grupo_da_loja" FOREIGN KEY ("grupo_id","loja_id") REFERENCES "public"."grupos_adicionais"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produtos_grupos_adicionais" ADD CONSTRAINT "produtos_grupos_adicionais_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produtos_grupos_adicionais" ADD CONSTRAINT "vinculo_produto_da_loja" FOREIGN KEY ("produto_id","loja_id") REFERENCES "public"."produtos"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produtos_grupos_adicionais" ADD CONSTRAINT "vinculo_grupo_da_loja" FOREIGN KEY ("grupo_id","loja_id") REFERENCES "public"."grupos_adicionais"("id","loja_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adicionais_grupo" ON "adicionais" USING btree ("grupo_id");