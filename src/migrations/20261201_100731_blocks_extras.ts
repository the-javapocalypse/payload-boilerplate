import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`posts_blocks_embed\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`caption\` text,
  	\`aspect\` text DEFAULT '16:9',
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_embed_order_idx\` ON \`posts_blocks_embed\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_embed_parent_id_idx\` ON \`posts_blocks_embed\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_embed_path_idx\` ON \`posts_blocks_embed\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_html\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`code\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_html_order_idx\` ON \`posts_blocks_html\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_html_parent_id_idx\` ON \`posts_blocks_html\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_html_path_idx\` ON \`posts_blocks_html\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`posts_blocks_reusable_block\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`pattern_id\` integer,
  	\`block_name\` text,
  	FOREIGN KEY (\`pattern_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_blocks_reusable_block_order_idx\` ON \`posts_blocks_reusable_block\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_reusable_block_parent_id_idx\` ON \`posts_blocks_reusable_block\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_reusable_block_path_idx\` ON \`posts_blocks_reusable_block\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`posts_blocks_reusable_block_pattern_idx\` ON \`posts_blocks_reusable_block\` (\`pattern_id\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_embed\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`caption\` text,
  	\`aspect\` text DEFAULT '16:9',
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_embed_order_idx\` ON \`_posts_v_blocks_embed\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_embed_parent_id_idx\` ON \`_posts_v_blocks_embed\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_embed_path_idx\` ON \`_posts_v_blocks_embed\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_html\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`code\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_html_order_idx\` ON \`_posts_v_blocks_html\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_html_parent_id_idx\` ON \`_posts_v_blocks_html\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_html_path_idx\` ON \`_posts_v_blocks_html\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_blocks_reusable_block\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`pattern_id\` integer,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`pattern_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_reusable_block_order_idx\` ON \`_posts_v_blocks_reusable_block\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_reusable_block_parent_id_idx\` ON \`_posts_v_blocks_reusable_block\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_reusable_block_path_idx\` ON \`_posts_v_blocks_reusable_block\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_blocks_reusable_block_pattern_idx\` ON \`_posts_v_blocks_reusable_block\` (\`pattern_id\`);`)
  await db.run(sql`CREATE TABLE \`pages_blocks_embed\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`caption\` text,
  	\`aspect\` text DEFAULT '16:9',
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`pages_blocks_embed_order_idx\` ON \`pages_blocks_embed\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_embed_parent_id_idx\` ON \`pages_blocks_embed\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_embed_path_idx\` ON \`pages_blocks_embed\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`pages_blocks_html\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`code\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`pages_blocks_html_order_idx\` ON \`pages_blocks_html\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_html_parent_id_idx\` ON \`pages_blocks_html\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_html_path_idx\` ON \`pages_blocks_html\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`pages_blocks_reusable_block\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`pattern_id\` integer,
  	\`block_name\` text,
  	FOREIGN KEY (\`pattern_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`pages_blocks_reusable_block_order_idx\` ON \`pages_blocks_reusable_block\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_reusable_block_parent_id_idx\` ON \`pages_blocks_reusable_block\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_reusable_block_path_idx\` ON \`pages_blocks_reusable_block\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`pages_blocks_reusable_block_pattern_idx\` ON \`pages_blocks_reusable_block\` (\`pattern_id\`);`)
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_embed\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`caption\` text,
  	\`aspect\` text DEFAULT '16:9',
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_embed_order_idx\` ON \`_pages_v_blocks_embed\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_embed_parent_id_idx\` ON \`_pages_v_blocks_embed\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_embed_path_idx\` ON \`_pages_v_blocks_embed\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_html\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`code\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_html_order_idx\` ON \`_pages_v_blocks_html\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_html_parent_id_idx\` ON \`_pages_v_blocks_html\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_html_path_idx\` ON \`_pages_v_blocks_html\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_reusable_block\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`pattern_id\` integer,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`pattern_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_reusable_block_order_idx\` ON \`_pages_v_blocks_reusable_block\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_reusable_block_parent_id_idx\` ON \`_pages_v_blocks_reusable_block\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_reusable_block_path_idx\` ON \`_pages_v_blocks_reusable_block\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_blocks_reusable_block_pattern_idx\` ON \`_pages_v_blocks_reusable_block\` (\`pattern_id\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_text\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`content\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_text_order_idx\` ON \`reusable_blocks_blocks_text\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_text_parent_id_idx\` ON \`reusable_blocks_blocks_text\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_text_path_idx\` ON \`reusable_blocks_blocks_text\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_image\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	\`width\` text DEFAULT 'content',
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_image_order_idx\` ON \`reusable_blocks_blocks_image\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_image_parent_id_idx\` ON \`reusable_blocks_blocks_image\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_image_path_idx\` ON \`reusable_blocks_blocks_image\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_image_image_idx\` ON \`reusable_blocks_blocks_image\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_pull_quote\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`quote\` text,
  	\`attribution\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_pull_quote_order_idx\` ON \`reusable_blocks_blocks_pull_quote\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_pull_quote_parent_id_idx\` ON \`reusable_blocks_blocks_pull_quote\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_pull_quote_path_idx\` ON \`reusable_blocks_blocks_pull_quote\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_callout\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`text\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_callout_order_idx\` ON \`reusable_blocks_blocks_callout\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_callout_parent_id_idx\` ON \`reusable_blocks_blocks_callout\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_callout_path_idx\` ON \`reusable_blocks_blocks_callout\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_two_columns\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`left\` text,
  	\`right\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_two_columns_order_idx\` ON \`reusable_blocks_blocks_two_columns\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_two_columns_parent_id_idx\` ON \`reusable_blocks_blocks_two_columns\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_two_columns_path_idx\` ON \`reusable_blocks_blocks_two_columns\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_gallery_images\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks_blocks_gallery\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_gallery_images_order_idx\` ON \`reusable_blocks_blocks_gallery_images\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_gallery_images_parent_id_idx\` ON \`reusable_blocks_blocks_gallery_images\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_gallery_images_image_idx\` ON \`reusable_blocks_blocks_gallery_images\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_gallery\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_gallery_order_idx\` ON \`reusable_blocks_blocks_gallery\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_gallery_parent_id_idx\` ON \`reusable_blocks_blocks_gallery\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_gallery_path_idx\` ON \`reusable_blocks_blocks_gallery\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_intro\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`standfirst\` text,
  	\`image_id\` integer,
  	\`block_name\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_intro_order_idx\` ON \`reusable_blocks_blocks_intro\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_intro_parent_id_idx\` ON \`reusable_blocks_blocks_intro\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_intro_path_idx\` ON \`reusable_blocks_blocks_intro\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_intro_image_idx\` ON \`reusable_blocks_blocks_intro\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_cover_banner\` (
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
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_cover_banner_order_idx\` ON \`reusable_blocks_blocks_cover_banner\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_cover_banner_parent_id_idx\` ON \`reusable_blocks_blocks_cover_banner\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_cover_banner_path_idx\` ON \`reusable_blocks_blocks_cover_banner\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_cover_banner_image_idx\` ON \`reusable_blocks_blocks_cover_banner\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_call_to_action\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`heading\` text,
  	\`paragraph\` text,
  	\`button_text\` text,
  	\`button_url\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_call_to_action_order_idx\` ON \`reusable_blocks_blocks_call_to_action\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_call_to_action_parent_id_idx\` ON \`reusable_blocks_blocks_call_to_action\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_call_to_action_path_idx\` ON \`reusable_blocks_blocks_call_to_action\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_form_block\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`form_id\` integer,
  	\`intro\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`form_id\`) REFERENCES \`forms\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_form_block_order_idx\` ON \`reusable_blocks_blocks_form_block\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_form_block_parent_id_idx\` ON \`reusable_blocks_blocks_form_block\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_form_block_path_idx\` ON \`reusable_blocks_blocks_form_block\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_form_block_form_idx\` ON \`reusable_blocks_blocks_form_block\` (\`form_id\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_embed\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`caption\` text,
  	\`aspect\` text DEFAULT '16:9',
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_embed_order_idx\` ON \`reusable_blocks_blocks_embed\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_embed_parent_id_idx\` ON \`reusable_blocks_blocks_embed\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_embed_path_idx\` ON \`reusable_blocks_blocks_embed\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks_blocks_html\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`code\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_html_order_idx\` ON \`reusable_blocks_blocks_html\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_html_parent_id_idx\` ON \`reusable_blocks_blocks_html\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_blocks_html_path_idx\` ON \`reusable_blocks_blocks_html\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`reusable_blocks\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`_status\` text DEFAULT 'draft'
  );
  `)
  await db.run(sql`CREATE INDEX \`reusable_blocks_updated_at_idx\` ON \`reusable_blocks\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks_created_at_idx\` ON \`reusable_blocks\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`reusable_blocks__status_idx\` ON \`reusable_blocks\` (\`_status\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_text\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`content\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_text_order_idx\` ON \`_reusable_blocks_v_blocks_text\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_text_parent_id_idx\` ON \`_reusable_blocks_v_blocks_text\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_text_path_idx\` ON \`_reusable_blocks_v_blocks_text\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_image\` (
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
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_image_order_idx\` ON \`_reusable_blocks_v_blocks_image\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_image_parent_id_idx\` ON \`_reusable_blocks_v_blocks_image\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_image_path_idx\` ON \`_reusable_blocks_v_blocks_image\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_image_image_idx\` ON \`_reusable_blocks_v_blocks_image\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_pull_quote\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`quote\` text,
  	\`attribution\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_pull_quote_order_idx\` ON \`_reusable_blocks_v_blocks_pull_quote\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_pull_quote_parent_id_idx\` ON \`_reusable_blocks_v_blocks_pull_quote\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_pull_quote_path_idx\` ON \`_reusable_blocks_v_blocks_pull_quote\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_callout\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`text\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_callout_order_idx\` ON \`_reusable_blocks_v_blocks_callout\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_callout_parent_id_idx\` ON \`_reusable_blocks_v_blocks_callout\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_callout_path_idx\` ON \`_reusable_blocks_v_blocks_callout\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_two_columns\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`left\` text,
  	\`right\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_two_columns_order_idx\` ON \`_reusable_blocks_v_blocks_two_columns\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_two_columns_parent_id_idx\` ON \`_reusable_blocks_v_blocks_two_columns\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_two_columns_path_idx\` ON \`_reusable_blocks_v_blocks_two_columns\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_gallery_images\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`caption\` text,
  	\`_uuid\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v_blocks_gallery\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_gallery_images_order_idx\` ON \`_reusable_blocks_v_blocks_gallery_images\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_gallery_images_parent_id_idx\` ON \`_reusable_blocks_v_blocks_gallery_images\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_gallery_images_image_idx\` ON \`_reusable_blocks_v_blocks_gallery_images\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_gallery\` (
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
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_gallery_order_idx\` ON \`_reusable_blocks_v_blocks_gallery\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_gallery_parent_id_idx\` ON \`_reusable_blocks_v_blocks_gallery\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_gallery_path_idx\` ON \`_reusable_blocks_v_blocks_gallery\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_intro\` (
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
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_intro_order_idx\` ON \`_reusable_blocks_v_blocks_intro\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_intro_parent_id_idx\` ON \`_reusable_blocks_v_blocks_intro\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_intro_path_idx\` ON \`_reusable_blocks_v_blocks_intro\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_intro_image_idx\` ON \`_reusable_blocks_v_blocks_intro\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_cover_banner\` (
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
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_cover_banner_order_idx\` ON \`_reusable_blocks_v_blocks_cover_banner\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_cover_banner_parent_id_idx\` ON \`_reusable_blocks_v_blocks_cover_banner\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_cover_banner_path_idx\` ON \`_reusable_blocks_v_blocks_cover_banner\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_cover_banner_image_idx\` ON \`_reusable_blocks_v_blocks_cover_banner\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_call_to_action\` (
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
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_call_to_action_order_idx\` ON \`_reusable_blocks_v_blocks_call_to_action\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_call_to_action_parent_id_idx\` ON \`_reusable_blocks_v_blocks_call_to_action\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_call_to_action_path_idx\` ON \`_reusable_blocks_v_blocks_call_to_action\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_form_block\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`form_id\` integer,
  	\`intro\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`form_id\`) REFERENCES \`forms\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_form_block_order_idx\` ON \`_reusable_blocks_v_blocks_form_block\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_form_block_parent_id_idx\` ON \`_reusable_blocks_v_blocks_form_block\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_form_block_path_idx\` ON \`_reusable_blocks_v_blocks_form_block\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_form_block_form_idx\` ON \`_reusable_blocks_v_blocks_form_block\` (\`form_id\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_embed\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`caption\` text,
  	\`aspect\` text DEFAULT '16:9',
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_embed_order_idx\` ON \`_reusable_blocks_v_blocks_embed\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_embed_parent_id_idx\` ON \`_reusable_blocks_v_blocks_embed\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_embed_path_idx\` ON \`_reusable_blocks_v_blocks_embed\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v_blocks_html\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`code\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_reusable_blocks_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_html_order_idx\` ON \`_reusable_blocks_v_blocks_html\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_html_parent_id_idx\` ON \`_reusable_blocks_v_blocks_html\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_blocks_html_path_idx\` ON \`_reusable_blocks_v_blocks_html\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`_reusable_blocks_v\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`parent_id\` integer,
  	\`version_title\` text,
  	\`version_updated_at\` text,
  	\`version_created_at\` text,
  	\`version__status\` text DEFAULT 'draft',
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`latest\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_parent_idx\` ON \`_reusable_blocks_v\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_version_version_updated_at_idx\` ON \`_reusable_blocks_v\` (\`version_updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_version_version_created_at_idx\` ON \`_reusable_blocks_v\` (\`version_created_at\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_version_version__status_idx\` ON \`_reusable_blocks_v\` (\`version__status\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_created_at_idx\` ON \`_reusable_blocks_v\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_updated_at_idx\` ON \`_reusable_blocks_v\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_reusable_blocks_v_latest_idx\` ON \`_reusable_blocks_v\` (\`latest\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_embed\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`caption\` text,
  	\`aspect\` text DEFAULT '16:9',
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_embed_order_idx\` ON \`presets_blocks_embed\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_embed_parent_id_idx\` ON \`presets_blocks_embed\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_embed_path_idx\` ON \`presets_blocks_embed\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_html\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`code\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_html_order_idx\` ON \`presets_blocks_html\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_html_parent_id_idx\` ON \`presets_blocks_html\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_html_path_idx\` ON \`presets_blocks_html\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_reusable_block\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`pattern_id\` integer,
  	\`block_name\` text,
  	FOREIGN KEY (\`pattern_id\`) REFERENCES \`reusable_blocks\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_reusable_block_order_idx\` ON \`presets_blocks_reusable_block\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_reusable_block_parent_id_idx\` ON \`presets_blocks_reusable_block\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_reusable_block_path_idx\` ON \`presets_blocks_reusable_block\` (\`_path\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_reusable_block_pattern_idx\` ON \`presets_blocks_reusable_block\` (\`pattern_id\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`reusable_blocks_id\` integer REFERENCES reusable_blocks(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_reusable_blocks_id_idx\` ON \`payload_locked_documents_rels\` (\`reusable_blocks_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`posts_blocks_embed\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_html\`;`)
  await db.run(sql`DROP TABLE \`posts_blocks_reusable_block\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_embed\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_html\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_blocks_reusable_block\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_embed\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_html\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_reusable_block\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_embed\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_html\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_reusable_block\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_text\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_image\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_pull_quote\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_callout\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_two_columns\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_gallery_images\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_gallery\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_intro\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_cover_banner\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_call_to_action\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_form_block\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_embed\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks_blocks_html\`;`)
  await db.run(sql`DROP TABLE \`reusable_blocks\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_text\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_image\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_pull_quote\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_callout\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_two_columns\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_gallery_images\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_gallery\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_intro\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_cover_banner\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_call_to_action\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_form_block\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_embed\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v_blocks_html\`;`)
  await db.run(sql`DROP TABLE \`_reusable_blocks_v\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_embed\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_html\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_reusable_block\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`posts_id\` integer,
  	\`pages_id\` integer,
  	\`categories_id\` integer,
  	\`tags_id\` integer,
  	\`comments_id\` integer,
  	\`media_id\` integer,
  	\`users_id\` integer,
  	\`presets_id\` integer,
  	\`forms_id\` integer,
  	\`form_submissions_id\` integer,
  	\`redirects_id\` integer,
  	\`menus_id\` integer,
  	\`payload_folders_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`categories_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tags_id\`) REFERENCES \`tags\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`comments_id\`) REFERENCES \`comments\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`presets_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`forms_id\`) REFERENCES \`forms\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`form_submissions_id\`) REFERENCES \`form_submissions\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`redirects_id\`) REFERENCES \`redirects\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`menus_id\`) REFERENCES \`menus\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`payload_folders_id\`) REFERENCES \`payload_folders\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "posts_id", "pages_id", "categories_id", "tags_id", "comments_id", "media_id", "users_id", "presets_id", "forms_id", "form_submissions_id", "redirects_id", "menus_id", "payload_folders_id") SELECT "id", "order", "parent_id", "path", "posts_id", "pages_id", "categories_id", "tags_id", "comments_id", "media_id", "users_id", "presets_id", "forms_id", "form_submissions_id", "redirects_id", "menus_id", "payload_folders_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_posts_id_idx\` ON \`payload_locked_documents_rels\` (\`posts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_categories_id_idx\` ON \`payload_locked_documents_rels\` (\`categories_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_tags_id_idx\` ON \`payload_locked_documents_rels\` (\`tags_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_comments_id_idx\` ON \`payload_locked_documents_rels\` (\`comments_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_presets_id_idx\` ON \`payload_locked_documents_rels\` (\`presets_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_forms_id_idx\` ON \`payload_locked_documents_rels\` (\`forms_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_form_submissions_id_idx\` ON \`payload_locked_documents_rels\` (\`form_submissions_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_redirects_id_idx\` ON \`payload_locked_documents_rels\` (\`redirects_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_menus_id_idx\` ON \`payload_locked_documents_rels\` (\`menus_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_payload_folders_id_idx\` ON \`payload_locked_documents_rels\` (\`payload_folders_id\`);`)
}
