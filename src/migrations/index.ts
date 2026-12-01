import * as migration_20261201_082247_baseline from './20261201_082247_baseline';
import * as migration_20261201_084147_roles_and_authors from './20261201_084147_roles_and_authors';
import * as migration_20261201_084526_taxonomy from './20261201_084526_taxonomy';
import * as migration_20261201_085208_pages_and_settings from './20261201_085208_pages_and_settings';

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
    name: '20261201_085208_pages_and_settings'
  },
];
