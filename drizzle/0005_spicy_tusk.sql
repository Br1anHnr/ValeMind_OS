CREATE TYPE "public"."expense_type" AS ENUM('fixo', 'projeto', 'variavel', 'imposto', 'reserva');--> statement-breakpoint
CREATE TYPE "public"."routine_frequency" AS ENUM('semanal', 'mensal');--> statement-breakpoint
CREATE TYPE "public"."strategic_goal_category" AS ENUM('financeiro', 'comercial', 'produto', 'operacional', 'marketing');--> statement-breakpoint
CREATE TYPE "public"."strategic_goal_period" AS ENUM('anual', 'trimestral', 'mensal');--> statement-breakpoint
CREATE TYPE "public"."strategic_goal_status" AS ENUM('nao_iniciada', 'em_andamento', 'em_risco', 'concluida');--> statement-breakpoint
CREATE TYPE "public"."task_category" AS ENUM('comercial', 'desenvolvimento', 'financeiro', 'estrategia', 'operacional');--> statement-breakpoint
CREATE TABLE "financial_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"description" text NOT NULL,
	"expense_type" "expense_type" DEFAULT 'fixo' NOT NULL,
	"category" text,
	"project_id" uuid,
	"amount" numeric(12, 2) NOT NULL,
	"due_date" date NOT NULL,
	"paid_at" date,
	"status" "financial_status" DEFAULT 'pendente' NOT NULL,
	"recurring" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_interactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"user_id" uuid,
	"channel" text DEFAULT 'WhatsApp' NOT NULL,
	"summary" text NOT NULL,
	"next_step" text,
	"interaction_date" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recurring_task_routines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text,
	"title" text NOT NULL,
	"description" text,
	"category" "task_category" DEFAULT 'operacional' NOT NULL,
	"priority" "task_priority" DEFAULT 'media' NOT NULL,
	"frequency" "routine_frequency" DEFAULT 'semanal' NOT NULL,
	"day_of_week" integer,
	"day_of_month" integer,
	"assignee_id" uuid,
	"strategic_goal_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_task_routines_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "strategic_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text,
	"title" text NOT NULL,
	"description" text,
	"year" integer DEFAULT 2027 NOT NULL,
	"period_type" "strategic_goal_period" DEFAULT 'anual' NOT NULL,
	"quarter" integer,
	"month" integer,
	"category" "strategic_goal_category" DEFAULT 'operacional' NOT NULL,
	"metric_key" text,
	"unit" text DEFAULT 'un' NOT NULL,
	"target_value" numeric(12, 2) DEFAULT '0' NOT NULL,
	"current_value" numeric(12, 2) DEFAULT '0' NOT NULL,
	"status" "strategic_goal_status" DEFAULT 'em_andamento' NOT NULL,
	"owner_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "strategic_goals_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "strategic_planning_config" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"year" integer DEFAULT 2027 NOT NULL,
	"mrr_milestones" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"simulator_defaults" jsonb NOT NULL,
	"commercial_targets" jsonb NOT NULL,
	"priority_segments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"priority_regions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "strategic_planning_config_year_unique" UNIQUE("year")
);
--> statement-breakpoint
CREATE TABLE "strategic_portfolio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"priority_2027" boolean DEFAULT false NOT NULL,
	"reusable_product" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "strategic_portfolio_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "segment" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "portfolio_category_id" uuid;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "existing_client_id" uuid;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "potential_setup_value" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "potential_monthly_fee" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "probability" integer;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "expected_close_date" date;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "expected_recurring_start_date" date;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "portfolio_category_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "category" "task_category" DEFAULT 'operacional' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "strategic_goal_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "routine_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "occurrence_key" text;--> statement-breakpoint
ALTER TABLE "financial_expenses" ADD CONSTRAINT "financial_expenses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_interactions" ADD CONSTRAINT "lead_interactions_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_interactions" ADD CONSTRAINT "lead_interactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_task_routines" ADD CONSTRAINT "recurring_task_routines_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_task_routines" ADD CONSTRAINT "recurring_task_routines_strategic_goal_id_strategic_goals_id_fk" FOREIGN KEY ("strategic_goal_id") REFERENCES "public"."strategic_goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strategic_goals" ADD CONSTRAINT "strategic_goals_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "financial_expenses_type_idx" ON "financial_expenses" USING btree ("expense_type");--> statement-breakpoint
CREATE INDEX "financial_expenses_project_id_idx" ON "financial_expenses" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "financial_expenses_due_date_idx" ON "financial_expenses" USING btree ("due_date");--> statement-breakpoint
CREATE INDEX "financial_expenses_status_idx" ON "financial_expenses" USING btree ("status");--> statement-breakpoint
CREATE INDEX "lead_interactions_lead_id_idx" ON "lead_interactions" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "lead_interactions_date_idx" ON "lead_interactions" USING btree ("interaction_date");--> statement-breakpoint
CREATE INDEX "strategic_goals_year_period_idx" ON "strategic_goals" USING btree ("year","period_type");--> statement-breakpoint
CREATE INDEX "strategic_goals_quarter_idx" ON "strategic_goals" USING btree ("quarter");--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_portfolio_category_id_strategic_portfolio_id_fk" FOREIGN KEY ("portfolio_category_id") REFERENCES "public"."strategic_portfolio"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_existing_client_id_clients_id_fk" FOREIGN KEY ("existing_client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_portfolio_category_id_strategic_portfolio_id_fk" FOREIGN KEY ("portfolio_category_id") REFERENCES "public"."strategic_portfolio"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_strategic_goal_id_strategic_goals_id_fk" FOREIGN KEY ("strategic_goal_id") REFERENCES "public"."strategic_goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_routine_id_recurring_task_routines_id_fk" FOREIGN KEY ("routine_id") REFERENCES "public"."recurring_task_routines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_existing_client_id_idx" ON "leads" USING btree ("existing_client_id");--> statement-breakpoint
CREATE INDEX "leads_portfolio_category_id_idx" ON "leads" USING btree ("portfolio_category_id");--> statement-breakpoint
CREATE INDEX "tasks_category_idx" ON "tasks" USING btree ("category");--> statement-breakpoint
CREATE INDEX "tasks_strategic_goal_id_idx" ON "tasks" USING btree ("strategic_goal_id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_occurrence_key_unique" UNIQUE("occurrence_key");