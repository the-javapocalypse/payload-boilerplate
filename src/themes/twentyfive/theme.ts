import { defineTheme } from '../contract'
import manifest from './manifest'

/**
 * Twenty Twenty-Five style: a 645px reading column with the Out Of Office look. It reuses the
 * base markup (templates, blocks, layout) and adds its look through `styles.css`.
 */
export default defineTheme(manifest, { templates: {} })
