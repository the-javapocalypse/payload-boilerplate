import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`posts_blocks_text\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`content\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_text_order_idx\` ON \`posts_blocks_text\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_text_parent_id_idx\` ON \`posts_blocks_text\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_text_path_idx\` ON \`posts_blocks_text\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_image\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	\`width\` text DEFAULT 'content',
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_image_order_idx\` ON \`posts_blocks_image\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_image_parent_id_idx\` ON \`posts_blocks_image\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_image_path_idx\` ON \`posts_blocks_image\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_image_image_idx\` ON \`posts_blocks_image\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_pull_quote\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`quote\` text,
  	\`attribution\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_pull_quote_order_idx\` ON \`posts_blocks_pull_quote\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_pull_quote_parent_id_idx\` ON \`posts_blocks_pull_quote\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_pull_quote_path_idx\` ON \`posts_blocks_pull_quote\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_callout\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`text\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_callout_order_idx\` ON \`posts_blocks_callout\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_callout_parent_id_idx\` ON \`posts_blocks_callout\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_callout_path_idx\` ON \`posts_blocks_callout\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_two_columns\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`left\` text,
  	\`right\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_two_columns_order_idx\` ON \`posts_blocks_two_columns\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_two_columns_parent_id_idx\` ON \`posts_blocks_two_columns\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_two_columns_path_idx\` ON \`posts_blocks_two_columns\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_gallery_images\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts_blocks_gallery\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_gallery_images_order_idx\` ON \`posts_blocks_gallery_images\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_gallery_images_parent_id_idx\` ON \`posts_blocks_gallery_images\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_gallery_images_image_idx\` ON \`posts_blocks_gallery_images\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_gallery\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_gallery_order_idx\` ON \`posts_blocks_gallery\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_gallery_parent_id_idx\` ON \`posts_blocks_gallery\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_gallery_path_idx\` ON \`posts_blocks_gallery\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_intro\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`standfirst\` text,
  	\`image_id\` integer,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_intro_order_idx\` ON \`posts_blocks_intro\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_intro_parent_id_idx\` ON \`posts_blocks_intro\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_intro_path_idx\` ON \`posts_blocks_intro\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_intro_image_idx\` ON \`posts_blocks_intro\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_cover_banner\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`heading\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_cover_banner_order_idx\` ON \`posts_blocks_cover_banner\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_cover_banner_parent_id_idx\` ON \`posts_blocks_cover_banner\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_cover_banner_path_idx\` ON \`posts_blocks_cover_banner\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_cover_banner_image_idx\` ON \`posts_blocks_cover_banner\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_call_to_action\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_call_to_action_order_idx\` ON \`posts_blocks_call_to_action\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_call_to_action_parent_id_idx\` ON \`posts_blocks_call_to_action\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_call_to_action_path_idx\` ON \`posts_blocks_call_to_action\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`excerpt\` text,
  	\`content\` text,
  	\`hero_id\` integer,
  	\`author\` text,
  	\`published_at\` text,
  	\`category_id\` integer,
  	\`slug\` text,
  	\`meta_title\` text,
  	\`meta_description\` text,
  	\`meta_image_id\` integer,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`_status\` text DEFAULT 'draft',
  	FOREIGN KEY (\`hero_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`category_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`meta_image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_hero_idx\` ON \`posts\` (\`hero_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_category_idx\` ON \`posts\` (\`category_id\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`posts_slug_idx\` ON \`posts\` (\`slug\`);`)
  await db.run(sql`CREATE INDEX \`posts_meta_meta_image_idx\` ON \`posts\` (\`meta_image_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_updated_at_idx\` ON \`posts\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`posts_created_at_idx\` ON \`posts\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`posts__status_idx\` ON \`posts\` (\`_status\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_text\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`content\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_text_order_idx\` ON \`_posts_v_blocks_text\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_text_parent_id_idx\` ON \`_posts_v_blocks_text\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_text_path_idx\` ON \`_posts_v_blocks_text\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_image\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	\`width\` text DEFAULT 'content',
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_image_order_idx\` ON \`_posts_v_blocks_image\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_image_parent_id_idx\` ON \`_posts_v_blocks_image\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_image_path_idx\` ON \`_posts_v_blocks_image\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_image_image_idx\` ON \`_posts_v_blocks_image\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_pull_quote\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`quote\` text,
  	\`attribution\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_pull_quote_order_idx\` ON \`_posts_v_blocks_pull_quote\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_pull_quote_parent_id_idx\` ON \`_posts_v_blocks_pull_quote\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_pull_quote_path_idx\` ON \`_posts_v_blocks_pull_quote\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_callout\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`text\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_callout_order_idx\` ON \`_posts_v_blocks_callout\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_callout_parent_id_idx\` ON \`_posts_v_blocks_callout\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_callout_path_idx\` ON \`_posts_v_blocks_callout\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_two_columns\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`left\` text,
  	\`right\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_two_columns_order_idx\` ON \`_posts_v_blocks_two_columns\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_two_columns_parent_id_idx\` ON \`_posts_v_blocks_two_columns\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_two_columns_path_idx\` ON \`_posts_v_blocks_two_columns\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_gallery_images\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	\`_uuid\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v_blocks_gallery\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_gallery_images_order_idx\` ON \`_posts_v_blocks_gallery_images\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_gallery_images_parent_id_idx\` ON \`_posts_v_blocks_gallery_images\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_gallery_images_image_idx\` ON \`_posts_v_blocks_gallery_images\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_gallery\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_gallery_order_idx\` ON \`_posts_v_blocks_gallery\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_gallery_parent_id_idx\` ON \`_posts_v_blocks_gallery\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_gallery_path_idx\` ON \`_posts_v_blocks_gallery\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_intro\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`standfirst\` text,
  	\`image_id\` integer,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_intro_order_idx\` ON \`_posts_v_blocks_intro\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_intro_parent_id_idx\` ON \`_posts_v_blocks_intro\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_intro_path_idx\` ON \`_posts_v_blocks_intro\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_intro_image_idx\` ON \`_posts_v_blocks_intro\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_cover_banner\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`heading\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_cover_banner_order_idx\` ON \`_posts_v_blocks_cover_banner\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_cover_banner_parent_id_idx\` ON \`_posts_v_blocks_cover_banner\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_cover_banner_path_idx\` ON \`_posts_v_blocks_cover_banner\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_cover_banner_image_idx\` ON \`_posts_v_blocks_cover_banner\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_call_to_action\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_call_to_action_order_idx\` ON \`_posts_v_blocks_call_to_action\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_call_to_action_parent_id_idx\` ON \`_posts_v_blocks_call_to_action\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_call_to_action_path_idx\` ON \`_posts_v_blocks_call_to_action\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`parent_id\` integer,
  	\`version_title\` text,
  	\`version_excerpt\` text,
  	\`version_content\` text,
  	\`version_hero_id\` integer,
  	\`version_author\` text,
  	\`version_published_at\` text,
  	\`version_category_id\` integer,
  	\`version_slug\` text,
  	\`version_meta_title\` text,
  	\`version_meta_description\` text,
  	\`version_meta_image_id\` integer,
  	\`version_updated_at\` text,
  	\`version_created_at\` text,
  	\`version__status\` text DEFAULT 'draft',
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`latest\` integer,
  	\`autosave\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`version_hero_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`version_category_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`version_meta_image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_parent_idx\` ON \`_posts_v\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_hero_idx\` ON \`_posts_v\` (\`version_hero_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_category_idx\` ON \`_posts_v\` (\`version_category_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_slug_idx\` ON \`_posts_v\` (\`version_slug\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_meta_version_meta_image_idx\` ON \`_posts_v\` (\`version_meta_image_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_updated_at_idx\` ON \`_posts_v\` (\`version_updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_created_at_idx\` ON \`_posts_v\` (\`version_created_at\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version__status_idx\` ON \`_posts_v\` (\`version__status\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_created_at_idx\` ON \`_posts_v\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_updated_at_idx\` ON \`_posts_v\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_latest_idx\` ON \`_posts_v\` (\`latest\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_autosave_idx\` ON \`_posts_v\` (\`autosave\`);`)
  await db.run(sql`CREATE TABLE \`categories\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text NOT NULL,
  	\`slug\` text NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`categories_slug_idx\` ON \`categories\` (\`slug\`);`)
  await db.run(sql`CREATE INDEX \`categories_updated_at_idx\` ON \`categories\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`categories_created_at_idx\` ON \`categories\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`media\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`alt\` text NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`url\` text,
  	\`thumbnail_u_r_l\` text,
  	\`filename\` text,
  	\`mime_type\` text,
  	\`filesize\` numeric,
  	\`width\` numeric,
  	\`height\` numeric,
  	\`focal_x\` numeric,
  	\`focal_y\` numeric
  );
  `)
  await db.run(sql`CREATE INDEX \`media_updated_at_idx\` ON \`media\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`media_created_at_idx\` ON \`media\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`media_filename_idx\` ON \`media\` (\`filename\`);`)
  await db.run(sql`CREATE TABLE \`users_sessions\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`created_at\` text,
  	\`expires_at\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`users_sessions_order_idx\` ON \`users_sessions\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`users_sessions_parent_id_idx\` ON \`users_sessions\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`users\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`email\` text NOT NULL,
  	\`reset_password_token\` text,
  	\`reset_password_expiration\` text,
  	\`salt\` text,
  	\`hash\` text,
  	\`reset_password_requested_at\` text,
  	\`login_attempts\` numeric DEFAULT 0,
  	\`lock_until\` text
  );
  `)
  await db.run(sql`CREATE INDEX \`users_updated_at_idx\` ON \`users\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`users_created_at_idx\` ON \`users\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`users_email_idx\` ON \`users\` (\`email\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_text\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`content\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_text_order_idx\` ON \`presets_blocks_text\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_text_parent_id_idx\` ON \`presets_blocks_text\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_text_path_idx\` ON \`presets_blocks_text\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_image\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	\`width\` text DEFAULT 'content',
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_image_order_idx\` ON \`presets_blocks_image\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_image_parent_id_idx\` ON \`presets_blocks_image\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_image_path_idx\` ON \`presets_blocks_image\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_image_image_idx\` ON \`presets_blocks_image\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_pull_quote\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`quote\` text,
  	\`attribution\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_pull_quote_order_idx\` ON \`presets_blocks_pull_quote\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_pull_quote_parent_id_idx\` ON \`presets_blocks_pull_quote\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_pull_quote_path_idx\` ON \`presets_blocks_pull_quote\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_callout\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`text\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_callout_order_idx\` ON \`presets_blocks_callout\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_callout_parent_id_idx\` ON \`presets_blocks_callout\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_callout_path_idx\` ON \`presets_blocks_callout\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_two_columns\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`left\` text,
  	\`right\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_two_columns_order_idx\` ON \`presets_blocks_two_columns\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_two_columns_parent_id_idx\` ON \`presets_blocks_two_columns\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_two_columns_path_idx\` ON \`presets_blocks_two_columns\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_gallery_images\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets_blocks_gallery\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_gallery_images_order_idx\` ON \`presets_blocks_gallery_images\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_gallery_images_parent_id_idx\` ON \`presets_blocks_gallery_images\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_gallery_images_image_idx\` ON \`presets_blocks_gallery_images\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_gallery\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_gallery_order_idx\` ON \`presets_blocks_gallery\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_gallery_parent_id_idx\` ON \`presets_blocks_gallery\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_gallery_path_idx\` ON \`presets_blocks_gallery\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_intro\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`standfirst\` text,
  	\`image_id\` integer,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_intro_order_idx\` ON \`presets_blocks_intro\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_intro_parent_id_idx\` ON \`presets_blocks_intro\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_intro_path_idx\` ON \`presets_blocks_intro\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_intro_image_idx\` ON \`presets_blocks_intro\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_cover_banner\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`heading\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_cover_banner_order_idx\` ON \`presets_blocks_cover_banner\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_cover_banner_parent_id_idx\` ON \`presets_blocks_cover_banner\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_cover_banner_path_idx\` ON \`presets_blocks_cover_banner\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_cover_banner_image_idx\` ON \`presets_blocks_cover_banner\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_call_to_action\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_call_to_action_order_idx\` ON \`presets_blocks_call_to_action\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_call_to_action_parent_id_idx\` ON \`presets_blocks_call_to_action\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_call_to_action_path_idx\` ON \`presets_blocks_call_to_action\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text NOT NULL,
  	\`preview_id\` integer,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`preview_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_preview_idx\` ON \`presets\` (\`preview_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_updated_at_idx\` ON \`presets\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`presets_created_at_idx\` ON \`presets\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`menus_items_children\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`type\` text DEFAULT 'link',
  	\`label\` text,
  	\`icon\` text,
  	\`link_type\` text DEFAULT 'route',
  	\`route\` text,
  	\`url\` text,
  	\`new_tab\` integer,
  	\`audience\` text DEFAULT 'everyone',
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`menus_items\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`menus_items_children_order_idx\` ON \`menus_items_children\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`menus_items_children_parent_id_idx\` ON \`menus_items_children\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`menus_items\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`type\` text DEFAULT 'link',
  	\`label\` text,
  	\`icon\` text,
  	\`link_type\` text DEFAULT 'route',
  	\`route\` text,
  	\`url\` text,
  	\`new_tab\` integer,
  	\`appearance\` text DEFAULT 'link',
  	\`sort_items\` integer,
  	\`audience\` text DEFAULT 'everyone',
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`menus\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`menus_items_order_idx\` ON \`menus_items\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`menus_items_parent_id_idx\` ON \`menus_items\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`menus\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`location\` text NOT NULL,
  	\`sort_all\` integer,
  	\`top_level_icons\` text DEFAULT 'hide',
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE INDEX \`menus_location_idx\` ON \`menus\` (\`location\`);`)
  await db.run(sql`CREATE INDEX \`menus_updated_at_idx\` ON \`menus\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`menus_created_at_idx\` ON \`menus\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`menus_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`posts_id\` integer,
  	\`categories_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`menus\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`categories_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`menus_rels_order_idx\` ON \`menus_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`menus_rels_parent_idx\` ON \`menus_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`menus_rels_path_idx\` ON \`menus_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`menus_rels_posts_id_idx\` ON \`menus_rels\` (\`posts_id\`);`)
  await db.run(sql`CREATE INDEX \`menus_rels_categories_id_idx\` ON \`menus_rels\` (\`categories_id\`);`)
  await db.run(sql`CREATE TABLE \`payload_kv\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`key\` text NOT NULL,
  	\`data\` text NOT NULL
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`payload_kv_key_idx\` ON \`payload_kv\` (\`key\`);`)
  await db.run(sql`CREATE TABLE \`payload_locked_documents\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`global_slug\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_global_slug_idx\` ON \`payload_locked_documents\` (\`global_slug\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_updated_at_idx\` ON \`payload_locked_documents\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_created_at_idx\` ON \`payload_locked_documents\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`posts_id\` integer,
  	\`categories_id\` integer,
  	\`media_id\` integer,
  	\`users_id\` integer,
  	\`presets_id\` integer,
  	\`menus_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`categories_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`presets_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`menus_id\`) REFERENCES \`menus\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_posts_id_idx\` ON \`payload_locked_documents_rels\` (\`posts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_categories_id_idx\` ON \`payload_locked_documents_rels\` (\`categories_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_presets_id_idx\` ON \`payload_locked_documents_rels\` (\`presets_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_menus_id_idx\` ON \`payload_locked_documents_rels\` (\`menus_id\`);`)
  await db.run(sql`CREATE TABLE \`payload_preferences\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`key\` text,
  	\`value\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE INDEX \`payload_preferences_key_idx\` ON \`payload_preferences\` (\`key\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_updated_at_idx\` ON \`payload_preferences\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_created_at_idx\` ON \`payload_preferences\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`payload_preferences_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_preferences\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_order_idx\` ON \`payload_preferences_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_parent_idx\` ON \`payload_preferences_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_path_idx\` ON \`payload_preferences_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_users_id_idx\` ON \`payload_preferences_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE TABLE \`payload_migrations\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text,
  	\`batch\` numeric,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE INDEX \`payload_migrations_updated_at_idx\` ON \`payload_migrations\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`payload_migrations_created_at_idx\` ON \`payload_migrations\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`site_settings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`site_title\` text DEFAULT 'Out Of Office' NOT NULL,
  	\`tagline\` text DEFAULT 'Notes from working somewhere else.',
  	\`logo_id\` integer,
  	\`footer_text\` text DEFAULT '© Out Of Office',
  	\`show_admin_link\` integer DEFAULT true,
  	\`show_tagline_in_header\` integer DEFAULT false,
  	\`updated_at\` text,
  	\`created_at\` text,
  	FOREIGN KEY (\`logo_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`site_settings_logo_idx\` ON \`site_settings\` (\`logo_id\`);`)
  await db.run(sql`CREATE TABLE \`appearance_settings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`theme_configuration_theme\` text DEFAULT 'cool' NOT NULL,
  	\`theme_configuration_color_mode\` text DEFAULT 'auto',
  	\`theme_configuration_allow_color_mode_toggle\` integer DEFAULT true,
  	\`theme_configuration_light_mode_background\` text DEFAULT '#ffffff',
  	\`theme_configuration_light_mode_foreground\` text DEFAULT '#0a0a0a',
  	\`theme_configuration_light_mode_primary\` text DEFAULT '#9372f7',
  	\`theme_configuration_light_mode_primary_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_light_mode_card\` text DEFAULT '#ffffff',
  	\`theme_configuration_light_mode_card_foreground\` text DEFAULT '#0a0a0a',
  	\`theme_configuration_light_mode_popover\` text DEFAULT '#ffffff',
  	\`theme_configuration_light_mode_popover_foreground\` text DEFAULT '#0a0a0a',
  	\`theme_configuration_light_mode_secondary\` text DEFAULT '#f4f4f5',
  	\`theme_configuration_light_mode_secondary_foreground\` text DEFAULT '#18181b',
  	\`theme_configuration_light_mode_muted\` text DEFAULT '#f4f4f5',
  	\`theme_configuration_light_mode_muted_foreground\` text DEFAULT '#71717a',
  	\`theme_configuration_light_mode_accent\` text DEFAULT '#f4f4f5',
  	\`theme_configuration_light_mode_accent_foreground\` text DEFAULT '#18181b',
  	\`theme_configuration_light_mode_destructive\` text DEFAULT '#ef4444',
  	\`theme_configuration_light_mode_destructive_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_light_mode_border\` text DEFAULT '#e4e4e7',
  	\`theme_configuration_light_mode_input\` text DEFAULT '#e4e4e7',
  	\`theme_configuration_light_mode_ring\` text DEFAULT '#18181b',
  	\`theme_configuration_light_mode_gradient_from\` text DEFAULT '#9372f7',
  	\`theme_configuration_light_mode_gradient_via\` text DEFAULT '#7c6ff0',
  	\`theme_configuration_light_mode_gradient_to\` text DEFAULT '#22d3ee',
  	\`theme_configuration_dark_mode_background\` text DEFAULT '#0a0a0a',
  	\`theme_configuration_dark_mode_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_dark_mode_primary\` text DEFAULT '#9372f7',
  	\`theme_configuration_dark_mode_primary_foreground\` text DEFAULT '#09090b',
  	\`theme_configuration_dark_mode_card\` text DEFAULT '#09090b',
  	\`theme_configuration_dark_mode_card_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_dark_mode_popover\` text DEFAULT '#09090b',
  	\`theme_configuration_dark_mode_popover_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_dark_mode_secondary\` text DEFAULT '#27272a',
  	\`theme_configuration_dark_mode_secondary_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_dark_mode_muted\` text DEFAULT '#27272a',
  	\`theme_configuration_dark_mode_muted_foreground\` text DEFAULT '#a1a1aa',
  	\`theme_configuration_dark_mode_accent\` text DEFAULT '#27272a',
  	\`theme_configuration_dark_mode_accent_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_dark_mode_destructive\` text DEFAULT '#7f1d1d',
  	\`theme_configuration_dark_mode_destructive_foreground\` text DEFAULT '#fafafa',
  	\`theme_configuration_dark_mode_border\` text DEFAULT '#27272a',
  	\`theme_configuration_dark_mode_input\` text DEFAULT '#27272a',
  	\`theme_configuration_dark_mode_ring\` text DEFAULT '#d4d4d8',
  	\`theme_configuration_dark_mode_gradient_from\` text DEFAULT '#9372f7',
  	\`theme_configuration_dark_mode_gradient_via\` text DEFAULT '#7c6ff0',
  	\`theme_configuration_dark_mode_gradient_to\` text DEFAULT '#22d3ee',
  	\`theme_configuration_typography_body_font\` text DEFAULT 'preset',
  	\`theme_configuration_typography_heading_font\` text DEFAULT 'preset',
  	\`theme_configuration_typography_body_font_custom\` text,
  	\`theme_configuration_typography_heading_font_custom\` text,
  	\`theme_configuration_typography_base_font_size\` text DEFAULT 'preset',
  	\`theme_configuration_typography_line_height\` text DEFAULT 'preset',
  	\`theme_configuration_typography_heading_weight\` text DEFAULT 'preset',
  	\`theme_configuration_typography_letter_spacing\` text DEFAULT 'preset',
  	\`theme_configuration_style_preset\` text DEFAULT '',
  	\`theme_configuration_border_radius\` text DEFAULT 'medium',
  	\`theme_configuration_spacing\` text DEFAULT 'medium',
  	\`theme_configuration_visual_effects_effect_style\` text DEFAULT 'flat',
  	\`theme_configuration_visual_effects_shadow_intensity\` text DEFAULT 'medium',
  	\`theme_configuration_visual_effects_backdrop_blur\` text DEFAULT 'none',
  	\`theme_configuration_visual_effects_glass_opacity\` numeric DEFAULT 60,
  	\`theme_configuration_visual_effects_border_style\` text DEFAULT 'solid',
  	\`theme_configuration_visual_effects_border_width\` text DEFAULT '1px',
  	\`theme_configuration_animation_level\` text DEFAULT 'medium',
  	\`theme_configuration_component_styles_button_variant\` text DEFAULT 'filled',
  	\`theme_configuration_component_styles_button_size\` text DEFAULT 'medium',
  	\`theme_configuration_component_styles_card_style\` text DEFAULT 'elevated',
  	\`theme_configuration_component_styles_card_hover_effect\` text DEFAULT 'lift',
  	\`theme_configuration_component_styles_navbar_style\` text DEFAULT 'solid',
  	\`theme_configuration_component_styles_footer_style\` text DEFAULT 'standard',
  	\`theme_configuration_component_styles_image_style\` text DEFAULT 'default',
  	\`theme_configuration_component_styles_link_style\` text DEFAULT 'underline-hover',
  	\`theme_configuration_component_styles_enable_scroll_reveal\` integer DEFAULT true,
  	\`theme_configuration_component_styles_enable_hover_animations\` integer DEFAULT true,
  	\`theme_configuration_custom_c_s_s\` text,
  	\`theme_configuration_custom_theme_presets\` text,
  	\`updated_at\` text,
  	\`created_at\` text
  );
  `)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`posts_blocks_text\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_image\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_pull_quote\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_callout\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_two_columns\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_gallery_images\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_gallery\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_intro\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_cover_banner\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_call_to_action\`;`)
  await db.run(sql`DROP TABLE \`posts\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_text\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_image\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_pull_quote\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_callout\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_two_columns\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_gallery_images\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_gallery\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_intro\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_cover_banner\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_call_to_action\`;`)
  await db.run(sql`DROP TABLE \`_posts_v\`;`)
  await db.run(sql`DROP TABLE \`categories\`;`)
  await db.run(sql`DROP TABLE \`media\`;`)
  await db.run(sql`DROP TABLE \`users_sessions\`;`)
  await db.run(sql`DROP TABLE \`users\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_text\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_image\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_pull_quote\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_callout\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_two_columns\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_gallery_images\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_gallery\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_intro\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_cover_banner\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_call_to_action\`;`)
  await db.run(sql`DROP TABLE \`presets\`;`)
  await db.run(sql`DROP TABLE \`menus_items_children\`;`)
  await db.run(sql`DROP TABLE \`menus_items\`;`)
  await db.run(sql`DROP TABLE \`menus\`;`)
  await db.run(sql`DROP TABLE \`menus_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_kv\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_preferences\`;`)
  await db.run(sql`DROP TABLE \`payload_preferences_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_migrations\`;`)
  await db.run(sql`DROP TABLE \`site_settings\`;`)
  await db.run(sql`DROP TABLE \`appearance_settings\`;`)
}
