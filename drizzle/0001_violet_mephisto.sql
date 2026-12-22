CREATE TABLE "schema_definitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"schema_name" varchar(120) NOT NULL,
	"prompt" text NOT NULL,
	"schema_json" jsonb NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schema_definitions" ADD CONSTRAINT "schema_definitions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "schema_definitions_project_version_uidx" ON "schema_definitions" USING btree ("project_id","version");--> statement-breakpoint
CREATE INDEX "schema_definitions_project_id_idx" ON "schema_definitions" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "schema_definitions_created_at_idx" ON "schema_definitions" USING btree ("created_at");