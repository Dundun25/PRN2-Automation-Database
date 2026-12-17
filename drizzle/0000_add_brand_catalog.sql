CREATE TABLE "activity_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"detail" text NOT NULL,
	"engineer" text NOT NULL,
	"timestamp_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "asset_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"kind" text NOT NULL,
	"has_versioning" boolean DEFAULT false NOT NULL,
	"default_brand" text DEFAULT 'Mitsubishi' NOT NULL,
	"default_blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allowed_blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_models" (
	"id" text PRIMARY KEY NOT NULL,
	"brand" text NOT NULL,
	"equip_type" text NOT NULL,
	"model_name" text NOT NULL,
	"usage_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_software_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"brand" text NOT NULL,
	"software_name" text NOT NULL,
	"version" text NOT NULL,
	"usage_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_softwares" (
	"id" text PRIMARY KEY NOT NULL,
	"brand" text NOT NULL,
	"equip_type" text NOT NULL,
	"software_name" text NOT NULL,
	"usage_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "node_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"node_id" text NOT NULL,
	"version" text NOT NULL,
	"file_name" text NOT NULL,
	"size_bytes" bigint DEFAULT 0 NOT NULL,
	"drive_file_id" text,
	"drive_web_view_link" text,
	"sha256" text,
	"engineer" text NOT NULL,
	"note" text NOT NULL,
	"timestamp_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nodes" (
	"id" text PRIMARY KEY NOT NULL,
	"parent_id" text,
	"kind" text NOT NULL,
	"class_id" text NOT NULL,
	"name" text NOT NULL,
	"folder_type" text,
	"symbol" text,
	"panel_spec" jsonb,
	"equip_type" text,
	"brand" text,
	"cpu_model" text,
	"software" text,
	"software_ver" text,
	"file_name" text,
	"current_version" text,
	"status" text DEFAULT 'synced',
	"checked_out_by" text,
	"checked_out_time" text,
	"checked_out_note" text,
	"primary_ip" text,
	"config_blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"drive_folder_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"display_name" text NOT NULL,
	"role" text DEFAULT 'engineer' NOT NULL,
	"shift" text DEFAULT 'Shift 1' NOT NULL,
	"password_hash" text NOT NULL,
	"active" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "node_versions" ADD CONSTRAINT "node_versions_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_activity_logs_category" ON "activity_logs" USING btree ("category");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_catalog_models_brand_type_name" ON "catalog_models" USING btree ("brand","equip_type","model_name");--> statement-breakpoint
CREATE INDEX "idx_catalog_models_brand" ON "catalog_models" USING btree ("brand");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_catalog_sw_versions_brand_sw_ver" ON "catalog_software_versions" USING btree ("brand","software_name","version");--> statement-breakpoint
CREATE INDEX "idx_catalog_sw_versions_sw" ON "catalog_software_versions" USING btree ("brand","software_name");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_catalog_softwares_brand_type_name" ON "catalog_softwares" USING btree ("brand","equip_type","software_name");--> statement-breakpoint
CREATE INDEX "idx_catalog_softwares_brand" ON "catalog_softwares" USING btree ("brand");--> statement-breakpoint
CREATE INDEX "idx_node_versions_node_id" ON "node_versions" USING btree ("node_id");--> statement-breakpoint
CREATE INDEX "idx_nodes_parent_id" ON "nodes" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_nodes_kind" ON "nodes" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "idx_nodes_primary_ip" ON "nodes" USING btree ("primary_ip");