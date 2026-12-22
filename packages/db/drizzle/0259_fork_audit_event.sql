CREATE TABLE "fork_audit_event" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"workspace_id" integer,
	"actor_user_id" text,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"place" text,
	"item" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fork_audit_event" ADD CONSTRAINT "fork_audit_event_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_audit_event" ADD CONSTRAINT "fork_audit_event_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fork_audit_event_workspace_idx" ON "fork_audit_event" USING btree ("workspace_id","id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "fork_audit_event_actor_idx" ON "fork_audit_event" USING btree ("actor_user_id");