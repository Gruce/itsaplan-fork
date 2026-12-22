CREATE TABLE "fork_workflow" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"name" text NOT NULL,
	"column_id" integer,
	"end_column_id" integer,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fork_workflow_project_name_uq" UNIQUE("project_id","name"),
	CONSTRAINT "fork_workflow_status_check" CHECK ("fork_workflow"."status" IN ('active', 'paused'))
);
--> statement-breakpoint
CREATE TABLE "fork_workflow_run" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" integer NOT NULL,
	"issue_id" integer NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"error" text,
	"started_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "fork_workflow_run_status_check" CHECK ("fork_workflow_run"."status" IN ('running', 'waiting', 'done', 'failed', 'canceled'))
);
--> statement-breakpoint
CREATE TABLE "fork_workflow_run_step" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" integer NOT NULL,
	"position" integer NOT NULL,
	"agent_id" integer,
	"prompt" text NOT NULL,
	"needs_approval" boolean NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"agent_run_id" integer,
	"note" text,
	"reviewed_by_user_id" text,
	CONSTRAINT "fork_workflow_run_step_position_uq" UNIQUE("run_id","position"),
	CONSTRAINT "fork_workflow_run_step_status_check" CHECK ("fork_workflow_run_step"."status" IN ('pending', 'running', 'review', 'done', 'failed', 'canceled'))
);
--> statement-breakpoint
CREATE TABLE "fork_workflow_step" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" integer NOT NULL,
	"position" integer NOT NULL,
	"agent_id" integer,
	"prompt" text NOT NULL,
	"needs_approval" boolean DEFAULT false NOT NULL,
	CONSTRAINT "fork_workflow_step_position_uq" UNIQUE("workflow_id","position")
);
--> statement-breakpoint
ALTER TABLE "fork_workflow" ADD CONSTRAINT "fork_workflow_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow" ADD CONSTRAINT "fork_workflow_column_id_project_column_id_fk" FOREIGN KEY ("column_id") REFERENCES "public"."project_column"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow" ADD CONSTRAINT "fork_workflow_end_column_id_project_column_id_fk" FOREIGN KEY ("end_column_id") REFERENCES "public"."project_column"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_run" ADD CONSTRAINT "fork_workflow_run_workflow_id_fork_workflow_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."fork_workflow"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_run" ADD CONSTRAINT "fork_workflow_run_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_run" ADD CONSTRAINT "fork_workflow_run_started_by_user_id_user_id_fk" FOREIGN KEY ("started_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_run_step" ADD CONSTRAINT "fork_workflow_run_step_run_id_fork_workflow_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."fork_workflow_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_run_step" ADD CONSTRAINT "fork_workflow_run_step_agent_id_ai_agent_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agent"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_run_step" ADD CONSTRAINT "fork_workflow_run_step_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_run_step" ADD CONSTRAINT "fork_workflow_run_step_reviewed_by_user_id_user_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_step" ADD CONSTRAINT "fork_workflow_step_workflow_id_fork_workflow_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."fork_workflow"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fork_workflow_step" ADD CONSTRAINT "fork_workflow_step_agent_id_ai_agent_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agent"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fork_workflow_column_idx" ON "fork_workflow" USING btree ("column_id");--> statement-breakpoint
CREATE INDEX "fork_workflow_end_column_idx" ON "fork_workflow" USING btree ("end_column_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fork_workflow_run_active_uq" ON "fork_workflow_run" USING btree ("workflow_id","issue_id") WHERE "fork_workflow_run"."status" IN ('running', 'waiting');--> statement-breakpoint
CREATE INDEX "fork_workflow_run_workflow_idx" ON "fork_workflow_run" USING btree ("workflow_id","id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "fork_workflow_run_issue_idx" ON "fork_workflow_run" USING btree ("issue_id","id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "fork_workflow_run_started_by_idx" ON "fork_workflow_run" USING btree ("started_by_user_id");--> statement-breakpoint
CREATE INDEX "fork_workflow_run_step_agent_idx" ON "fork_workflow_run_step" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "fork_workflow_run_step_agent_run_idx" ON "fork_workflow_run_step" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "fork_workflow_run_step_reviewed_by_idx" ON "fork_workflow_run_step" USING btree ("reviewed_by_user_id");--> statement-breakpoint
CREATE INDEX "fork_workflow_step_agent_idx" ON "fork_workflow_step" USING btree ("agent_id");--> statement-breakpoint
CREATE TRIGGER fork_workflow_run_rev AFTER INSERT OR UPDATE OR DELETE ON fork_workflow_run
  FOR EACH ROW EXECUTE FUNCTION rev_issue_child('issue_id', 'detail');
