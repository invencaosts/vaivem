ALTER TABLE "pedidos" ADD COLUMN "localizacao" jsonb;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "posicao_rota" integer;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "previsao_chegada" timestamp with time zone;