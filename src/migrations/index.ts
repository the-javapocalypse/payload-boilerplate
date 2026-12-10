import * as migration_20261201_082247_baseline from './20261201_082247_baseline';
import * as migration_20261201_084147_roles_and_authors from './20261201_084147_roles_and_authors';
import * as migration_20261201_084526_taxonomy from './20261201_084526_taxonomy';
import * as migration_20261201_085208_pages_and_settings from './20261201_085208_pages_and_settings';
import * as migration_20261201_091103_post_extras_media from './20261201_091103_post_extras_media';
import * as migration_20261201_092127_themes_global from './20261201_092127_themes_global';
import * as migration_20261201_093709_comments from './20261201_093709_comments';
import * as migration_20261201_094559_forms from './20261201_094559_forms';
import * as migration_20261201_095915_seo_redirects from './20261201_095915_seo_redirects';
import * as migration_20261201_100731_blocks_extras from './20261201_100731_blocks_extras';
import * as migration_20261201_114001_perf_indexes from './20261201_114001_perf_indexes';
import * as migration_20261210_103808_home_blocks from './20261210_103808_home_blocks';

export const migrations = [
  {
    up: migration_20261201_082247_baseline.up,
    down: migration_20261201_082247_baseline.down,
    name: '20261201_082247_baseline',
  },
  {
    up: migration_20261201_084147_roles_and_authors.up,
    down: migration_20261201_084147_roles_and_authors.down,
    name: '20261201_084147_roles_and_authors',
  },
  {
    up: migration_20261201_084526_taxonomy.up,
    down: migration_20261201_084526_taxonomy.down,
    name: '20261201_084526_taxonomy',
  },
  {
    up: migration_20261201_085208_pages_and_settings.up,
    down: migration_20261201_085208_pages_and_settings.down,
    name: '20261201_085208_pages_and_settings',
  },
  {
    up: migration_20261201_091103_post_extras_media.up,
    down: migration_20261201_091103_post_extras_media.down,
    name: '20261201_091103_post_extras_media',
  },
  {
    up: migration_20261201_092127_themes_global.up,
    down: migration_20261201_092127_themes_global.down,
    name: '20261201_092127_themes_global',
  },
  {
    up: migration_20261201_093709_comments.up,
    down: migration_20261201_093709_comments.down,
    name: '20261201_093709_comments',
  },
  {
    up: migration_20261201_094559_forms.up,
    down: migration_20261201_094559_forms.down,
    name: '20261201_094559_forms',
  },
  {
    up: migration_20261201_095915_seo_redirects.up,
    down: migration_20261201_095915_seo_redirects.down,
    name: '20261201_095915_seo_redirects',
  },
  {
    up: migration_20261201_100731_blocks_extras.up,
    down: migration_20261201_100731_blocks_extras.down,
    name: '20261201_100731_blocks_extras',
  },
  {
    up: migration_20261201_114001_perf_indexes.up,
    down: migration_20261201_114001_perf_indexes.down,
    name: '20261201_114001_perf_indexes',
  },
  {
    up: migration_20261210_103808_home_blocks.up,
    down: migration_20261210_103808_home_blocks.down,
    name: '20261210_103808_home_blocks'
  },
];
