import { redirect } from 'next/navigation'

/** Appearance > Themes lives in the sidebar as the `themes` global; its edit view is the picker at /admin/themes. */
export function ThemesRedirect(): never {
  redirect('/admin/themes')
}
