# Project subagents

| Agent | Use when | Touches schema? |
| --- | --- | --- |
| `payload-schema` | Changing collections, globals, fields; type and importmap regeneration; data-shape scripts; seed safety | Yes (owner) |
| `block-builder` | Adding or changing a content block end to end (config, SVGs, renderer, preset) | Yes (adds tables) |
| `theme-builder` | Creating or editing a theme in `src/themes/<slug>/` against the theme contract | No |
| `admin-ux` | Admin views, dashboard, custom field components, nav groups, `custom.scss` | No (hands off to payload-schema) |
| `frontend-qa` | Verification only: tsc, lint, int and e2e tests, route matrix, layout checks. Never fixes code | No |
| `plugin-integrator` | Evaluating and adding plugins, compatibility checks, upgrade-risk notes | Often (hands off to payload-schema) |

## Orchestration rules

- Schema-touching work runs serially: `payload-schema`, `block-builder` (new blocks), and `plugin-integrator` (plugins that add collections or fields) must never run in parallel. They share `src/payload-types.ts`, the importmap, and the one Mongo database.
- Non-schema agents (`theme-builder`, `admin-ux`) can run in parallel with each other, but not while a data script is running.
- Run `frontend-qa` last, after the others finish, and feed its failures back to the owning agent.
- All agents share the safety rules: back up the Mongo database (`scripts/backup-db.sh`) before data scripts, never commit `.env` (it holds the Mongo connection string), npm not pnpm, one dev server on port 3000 only, never edit `node_modules`, no `git push`.
