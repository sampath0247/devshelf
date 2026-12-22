CREATE TABLE "auth_rate_limits" (
	"key" varchar(255) PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"attempt_count" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"role" varchar(32) DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uidx" ON "users" USING btree ("email");
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "user_id" uuid;
--> statement-breakpoint
INSERT INTO "users" ("name", "email", "password_hash", "role")
SELECT 'DevShelf Owner', 'owner@devshelf.local', '!LOCKED_OWNER_BOOTSTRAP!', 'owner'
WHERE EXISTS (SELECT 1 FROM "projects" WHERE "user_id" IS NULL)
ON CONFLICT ("email") DO NOTHING;
--> statement-breakpoint
UPDATE "projects"
SET "user_id" = (SELECT "id" FROM "users" WHERE "email" = 'owner@devshelf.local' LIMIT 1)
WHERE "user_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "user_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "projects_user_id_idx" ON "projects" USING btree ("user_id");
