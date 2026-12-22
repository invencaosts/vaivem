CREATE TABLE "sessoes_clientes" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"cliente_id" uuid NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"telefone" text NOT NULL,
	"nome" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cliente_telefone" UNIQUE("loja_id","telefone")
);
--> statement-breakpoint
CREATE TABLE "codigos_acesso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"telefone" text NOT NULL,
	"ip_hash" text NOT NULL,
	"codigo_hash" text NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "cliente_id" uuid;--> statement-breakpoint
ALTER TABLE "lojas" ADD COLUMN "whatsapp_numero" text;--> statement-breakpoint
ALTER TABLE "lojas" ADD COLUMN "whatsapp_desde" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lojas" ADD COLUMN "whatsapp_conectado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lojas" ADD COLUMN "exige_codigo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "sessoes_clientes" ADD CONSTRAINT "sessoes_clientes_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "codigos_acesso" ADD CONSTRAINT "codigos_acesso_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessoes_clientes_cliente" ON "sessoes_clientes" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "codigos_loja_data" ON "codigos_acesso" USING btree ("loja_id","criado_em");--> statement-breakpoint
CREATE INDEX "codigos_ip_data" ON "codigos_acesso" USING btree ("ip_hash","criado_em");--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pedidos_cliente" ON "pedidos" USING btree ("cliente_id","criado_em");