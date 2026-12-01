import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE INDEX \`posts_sticky_idx\` ON \`posts\` (\`sticky\`);`)
  await db.run(sql`CREATE INDEX \`posts_visibility_idx\` ON \`posts\` (\`visibility\`);`)
  await db.run(sql`CREATE INDEX \`posts_published_at_idx\` ON \`posts\` (\`published_at\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_sticky_idx\` ON \`_posts_v\` (\`version_sticky\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_visibility_idx\` ON \`_posts_v\` (\`version_visibility\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_published_at_idx\` ON \`_posts_v\` (\`version_published_at\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX \`posts_sticky_idx\`;`)
  await db.run(sql`DROP INDEX \`posts_visibility_idx\`;`)
  await db.run(sql`DROP INDEX \`posts_published_at_idx\`;`)
  await db.run(sql`DROP INDEX \`_posts_v_version_version_sticky_idx\`;`)
  await db.run(sql`DROP INDEX \`_posts_v_version_version_visibility_idx\`;`)
  await db.run(sql`DROP INDEX \`_posts_v_version_version_published_at_idx\`;`)
}
