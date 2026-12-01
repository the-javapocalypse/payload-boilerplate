import * as migration_20261201_082247_baseline from './20261201_082247_baseline';
import * as migration_20261201_084147_roles_and_authors from './20261201_084147_roles_and_authors';

export const migrations = [
  {
    up: migration_20261201_082247_baseline.up,
    down: migration_20261201_082247_baseline.down,
    name: '20261201_082247_baseline',
  },
  {
    up: migration_20261201_084147_roles_and_authors.up,
    down: migration_20261201_084147_roles_and_authors.down,
    name: '20261201_084147_roles_and_authors'
  },
];
