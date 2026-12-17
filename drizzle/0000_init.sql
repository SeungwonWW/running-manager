CREATE TABLE "alert_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"race_no" integer NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "alert_log_once" UNIQUE("race_no","kind","key")
);
--> statement-breakpoint
CREATE TABLE "favorites" (
	"race_no" integer PRIMARY KEY NOT NULL,
	"added_on" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "races" (
	"no" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"date" text NOT NULL,
	"region" text NOT NULL,
	"place" text NOT NULL,
	"kinds" jsonb NOT NULL,
	"registration_raw" text DEFAULT '' NOT NULL,
	"homepage" text,
	"course_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refresh_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean,
	"error" text,
	"race_count" integer,
	"detail_failures" integer,
	"alerts_sent" integer,
	"alert_failures" integer
);
--> statement-breakpoint
CREATE INDEX "refresh_runs_started_idx" ON "refresh_runs" USING btree ("started_at");