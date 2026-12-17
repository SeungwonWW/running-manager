CREATE TABLE "routes" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"route" jsonb NOT NULL,
	"segs" jsonb NOT NULL,
	"distance_m" double precision NOT NULL,
	"is_loop" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
