import type { Category, CategoryId } from './types'

/**
 * Category identity comes from the emoji. The tint stays inside the Friender
 * palette so the feed reads as one calm surface instead of nine accents.
 */
export const CATEGORIES: Category[] = [
  { id: 'hiking', label: 'Hiking', emoji: '🥾', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'run', label: 'Running', emoji: '🏃', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'sports', label: 'Sports', emoji: '🏀', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'coffee', label: 'Coffee', emoji: '☕', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'food', label: 'Food', emoji: '🍜', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'gaming', label: 'Gaming', emoji: '🎮', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'music', label: 'Music', emoji: '🎧', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'study', label: 'Study', emoji: '📚', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
  { id: 'arts', label: 'Arts', emoji: '🎨', tile: 'from-brand/15 to-brand/5', text: 'text-brand', hex: '#4a7a9e' },
]

export function categoryById(id: CategoryId): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]
}

export const RADIUS_OPTIONS = [1000, 2000, 3000, 5000, 8000, 12000, 20000]
