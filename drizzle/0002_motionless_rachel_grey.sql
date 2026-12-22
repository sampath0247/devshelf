CREATE TABLE "generated_tables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"schema_definition_id" uuid NOT NULL,
	"schema_version" integer NOT NULL,
	"entity_name" varchar(80) NOT NULL,
	"table_name" varchar(120) NOT NULL,
	"is_join_table" boolean DEFAULT false NOT NULL,
	"status" varchar(32) NOT NULL,
	"structure_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generated_tables" ADD CONSTRAINT "generated_tables_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_tables" ADD CONSTRAINT "generated_tables_schema_definition_id_schema_definitions_id_fk" FOREIGN KEY ("schema_definition_id") REFERENCES "public"."schema_definitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "generated_tables_table_name_uidx" ON "generated_tables" USING btree ("table_name");--> statement-breakpoint
CREATE UNIQUE INDEX "generated_tables_project_entity_uidx" ON "generated_tables" USING btree ("project_id","entity_name");--> statement-breakpoint
CREATE INDEX "generated_tables_project_id_idx" ON "generated_tables" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "generated_tables_schema_id_idx" ON "generated_tables" USING btree ("schema_definition_id");