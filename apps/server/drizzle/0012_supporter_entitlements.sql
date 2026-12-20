CREATE TABLE "supporter_entitlements" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"plan" text,
	"state" text NOT NULL,
	"expires_at" timestamp with time zone,
	"token_sha256" text NOT NULL,
	"linked_token_sha256" text,
	"test_purchase" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supporter_entitlements_token_sha256_unique" UNIQUE("token_sha256"),
	CONSTRAINT "supporter_entitlements_token_sha256" CHECK ("supporter_entitlements"."token_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "supporter_entitlements_linked_sha256" CHECK ("supporter_entitlements"."linked_token_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "supporter_entitlements_plan" CHECK ("supporter_entitlements"."plan" IN ('monthly', 'yearly')),
	CONSTRAINT "supporter_entitlements_state" CHECK ("supporter_entitlements"."state" ~ '^[A-Z_]{1,40}$')
);
--> statement-breakpoint
ALTER TABLE "supporter_entitlements" ADD CONSTRAINT "supporter_entitlements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;