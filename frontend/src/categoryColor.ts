import { DEFAULT_CATEGORY_NAME } from './constants'

const PALETTE_SIZE = 5

/** CSS color of a category: gray for Other, else one of the palette tokens picked from its id (stable across renames and reorders). */
export function categoryColor(category: { id: string; name: string }) {
  if (category.name === DEFAULT_CATEGORY_NAME) return 'var(--cat-other)'
  let hash = 0
  for (const ch of category.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return `var(--cat-${hash % PALETTE_SIZE})`
}
