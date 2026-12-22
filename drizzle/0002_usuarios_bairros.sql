CREATE TYPE "public"."papel_usuario" AS ENUM('MASTER', 'ADMIN', 'ATTENDANT', 'COURIER');--> statement-breakpoint
CREATE TABLE "mapas_cidades" (
	"chave" text PRIMARY KEY NOT NULL,
	"dados" jsonb NOT NULL,
	"consultado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "regioes_entrega" ADD COLUMN "cidade_toda" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "regioes_entrega" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "regioes_entrega" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "entregador_id" uuid;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "nome" text;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "papel" "papel_usuario";--> statement-breakpoint
-- Quem já tinha acesso ao painel continua com acesso total.
UPDATE "usuarios" SET "nome" = split_part("email", '@', 1), "papel" = 'MASTER';--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "nome" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "papel" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "permissoes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_entregador_id_usuarios_id_fk" FOREIGN KEY ("entregador_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuario_tem_acesso" CHECK ("usuarios"."papel" = 'MASTER' or jsonb_array_length("usuarios"."permissoes") > 0);