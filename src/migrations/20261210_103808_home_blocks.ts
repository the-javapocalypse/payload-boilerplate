import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`presets_blocks_hero\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`eyebrow\` text,
  	\`headline\` text,
  	\`standfirst\` text,
  	\`caption\` text,
  	\`show_search\` integer DEFAULT true,
  	\`search_placeholder\` text DEFAULT 'Where should we take you?',
  	\`show_scroll_cue\` integer DEFAULT true,
  	\`height\` text DEFAULT 'screen',
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_hero_order_idx\` ON \`presets_blocks_hero\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_hero_parent_id_idx\` ON \`presets_blocks_hero\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_hero_path_idx\` ON \`presets_blocks_hero\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_hero_image_idx\` ON \`presets_blocks_hero\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_feature_circles_items\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`label\` text,
  	\`title\` text,
  	\`url\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets_blocks_feature_circles\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_feature_circles_items_order_idx\` ON \`presets_blocks_feature_circles_items\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_feature_circles_items_parent_id_idx\` ON \`presets_blocks_feature_circles_items\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_feature_circles_items_image_idx\` ON \`presets_blocks_feature_circles_items\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_feature_circles\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_feature_circles_order_idx\` ON \`presets_blocks_feature_circles\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_feature_circles_parent_id_idx\` ON \`presets_blocks_feature_circles\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_feature_circles_path_idx\` ON \`presets_blocks_feature_circles\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_latest_posts\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`eyebrow\` text,
  	\`heading\` text,
  	\`category_id\` integer,
  	\`limit\` numeric DEFAULT 4,
  	\`view_all_label\` text DEFAULT 'View all',
  	\`view_all_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`category_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_latest_posts_order_idx\` ON \`presets_blocks_latest_posts\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_latest_posts_parent_id_idx\` ON \`presets_blocks_latest_posts\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_latest_posts_path_idx\` ON \`presets_blocks_latest_posts\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_latest_posts_category_idx\` ON \`presets_blocks_latest_posts\` (\`category_id\`);`)
  await db.run(sql`CREATE TABLE \`pages_blocks_hero\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`eyebrow\` text,
  	\`headline\` text,
  	\`standfirst\` text,
  	\`caption\` text,
  	\`show_search\` integer DEFAULT true,
  	\`search_placeholder\` text DEFAULT 'Where should we take you?',
  	\`show_scroll_cue\` integer DEFAULT true,
  	\`height\` text DEFAULT 'screen',
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`pages_blocks_hero_order_idx\` ON \`pages_blocks_hero\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_hero_parent_id_idx\` ON \`pages_blocks_hero\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_hero_path_idx\` ON \`pages_blocks_hero\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_hero_image_idx\` ON \`pages_blocks_hero\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`pages_blocks_feature_circles_items\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`label\` text,
  	\`title\` text,
  	\`url\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages_blocks_feature_circles\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`pages_blocks_feature_circles_items_order_idx\` ON \`pages_blocks_feature_circles_items\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_feature_circles_items_parent_id_idx\` ON \`pages_blocks_feature_circles_items\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_feature_circles_items_image_idx\` ON \`pages_blocks_feature_circles_items\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`pages_blocks_feature_circles\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`pages_blocks_feature_circles_order_idx\` ON \`pages_blocks_feature_circles\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_feature_circles_parent_id_idx\` ON \`pages_blocks_feature_circles\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_feature_circles_path_idx\` ON \`pages_blocks_feature_circles\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`pages_blocks_latest_posts\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`eyebrow\` text,
  	\`heading\` text,
  	\`category_id\` integer,
  	\`limit\` numeric DEFAULT 4,
  	\`view_all_label\` text DEFAULT 'View all',
  	\`view_all_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`category_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`pages_blocks_latest_posts_order_idx\` ON \`pages_blocks_latest_posts\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_latest_posts_parent_id_idx\` ON \`pages_blocks_latest_posts\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_latest_posts_path_idx\` ON \`pages_blocks_latest_posts\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_latest_posts_category_idx\` ON \`pages_blocks_latest_posts\` (\`category_id\`);`)
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_hero\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`eyebrow\` text,
  	\`headline\` text,
  	\`standfirst\` text,
  	\`caption\` text,
  	\`show_search\` integer DEFAULT true,
  	\`search_placeholder\` text DEFAULT 'Where should we take you?',
  	\`show_scroll_cue\` integer DEFAULT true,
  	\`height\` text DEFAULT 'screen',
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_hero_order_idx\` ON \`_pages_v_blocks_hero\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_hero_parent_id_idx\` ON \`_pages_v_blocks_hero\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_hero_path_idx\` ON \`_pages_v_blocks_hero\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_hero_image_idx\` ON \`_pages_v_blocks_hero\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_feature_circles_items\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`label\` text,
  	\`title\` text,
  	\`url\` text,
  	\`_uuid\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v_blocks_feature_circles\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_feature_circles_items_order_idx\` ON \`_pages_v_blocks_feature_circles_items\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_feature_circles_items_parent_id_idx\` ON \`_pages_v_blocks_feature_circles_items\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_feature_circles_items_image_idx\` ON \`_pages_v_blocks_feature_circles_items\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_feature_circles\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_feature_circles_order_idx\` ON \`_pages_v_blocks_feature_circles\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_feature_circles_parent_id_idx\` ON \`_pages_v_blocks_feature_circles\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_feature_circles_path_idx\` ON \`_pages_v_blocks_feature_circles\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_latest_posts\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`eyebrow\` text,
  	\`heading\` text,
  	\`category_id\` integer,
  	\`limit\` numeric DEFAULT 4,
  	\`view_all_label\` text DEFAULT 'View all',
  	\`view_all_url\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`category_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_latest_posts_order_idx\` ON \`_pages_v_blocks_latest_posts\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_latest_posts_parent_id_idx\` ON \`_pages_v_blocks_latest_posts\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_latest_posts_path_idx\` ON \`_pages_v_blocks_latest_posts\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_latest_posts_category_idx\` ON \`_pages_v_blocks_latest_posts\` (\`category_id\`);`)
  await db.run(sql`ALTER TABLE \`posts_blocks_cover_banner\` ADD \`eyebrow\` text;`)
  await db.run(sql`ALTER TABLE \`_posts_v_blocks_cover_banner\` ADD \`eyebrow\` text;`)
  await db.run(sql`ALTER TABLE \`reusable_blocks_blocks_cover_banner\` ADD \`eyebrow\` text;`)
  await db.run(sql`ALTER TABLE \`_reusable_blocks_v_blocks_cover_banner\` ADD \`eyebrow\` text;`)
  await db.run(sql`ALTER TABLE \`presets_blocks_cover_banner\` ADD \`eyebrow\` text;`)
  await db.run(sql`ALTER TABLE \`pages_blocks_cover_banner\` ADD \`eyebrow\` text;`)
  await db.run(sql`ALTER TABLE \`_pages_v_blocks_cover_banner\` ADD \`eyebrow\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`presets_blocks_hero\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_feature_circles_items\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_feature_circles\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_latest_posts\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_hero\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_feature_circles_items\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_feature_circles\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_latest_posts\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_hero\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_feature_circles_items\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_feature_circles\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_latest_posts\`;`)
  await db.run(sql`ALTER TABLE \`posts_blocks_cover_banner\` DROP COLUMN \`eyebrow\`;`)
  await db.run(sql`ALTER TABLE \`_posts_v_blocks_cover_banner\` DROP COLUMN \`eyebrow\`;`)
  await db.run(sql`ALTER TABLE \`reusable_blocks_blocks_cover_banner\` DROP COLUMN \`eyebrow\`;`)
  await db.run(sql`ALTER TABLE \`_reusable_blocks_v_blocks_cover_banner\` DROP COLUMN \`eyebrow\`;`)
  await db.run(sql`ALTER TABLE \`presets_blocks_cover_banner\` DROP COLUMN \`eyebrow\`;`)
  await db.run(sql`ALTER TABLE \`pages_blocks_cover_banner\` DROP COLUMN \`eyebrow\`;`)
  await db.run(sql`ALTER TABLE \`_pages_v_blocks_cover_banner\` DROP COLUMN \`eyebrow\`;`)
}
