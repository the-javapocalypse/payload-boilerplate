import * as migration_20261201_082247_baseline from './20261201_082247_baseline';

export const migrations = [
  {
    up: migration_20261201_082247_baseline.up,
    down: migration_20261201_082247_baseline.down,
    name: '20261201_082247_baseline'
  },
];
