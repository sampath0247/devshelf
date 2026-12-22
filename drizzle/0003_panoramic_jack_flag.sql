CREATE TABLE "rate_limit_windows" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"request_count" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "simulation_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"latency_enabled" boolean DEFAULT false NOT NULL,
	"latency_min_ms" integer DEFAULT 200 NOT NULL,
	"latency_max_ms" integer DEFAULT 1000 NOT NULL,
	"random_error_enabled" boolean DEFAULT false NOT NULL,
	"random_error_probability" integer DEFAULT 10 NOT NULL,
	"random_error_status" integer DEFAULT 500 NOT NULL,
	"custom_error_enabled" boolean DEFAULT false NOT NULL,
	"custom_error_status" integer DEFAULT 503 NOT NULL,
	"custom_error_message" text DEFAULT 'Service temporarily unavailable.' NOT NULL,
	"rate_limit_enabled" boolean DEFAULT false NOT NULL,
	"rate_limit_max_requests" integer DEFAULT 60 NOT NULL,
	"rate_limit_window_seconds" integer DEFAULT 60 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rate_limit_windows" ADD CONSTRAINT "rate_limit_windows_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "simulation_configs" ADD CONSTRAINT "simulation_configs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "simulation_configs_project_uidx" ON "simulation_configs" USING btree ("project_id");