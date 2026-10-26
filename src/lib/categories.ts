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

export const AVATAR_EMOJI = [
  '🙂',
  '😎',
  '🦊',
  '🐼',
  '🐙',
  '🦉',
  '🌿',
  '⚡',
  '🎧',
  '🛹',
  '☕',
  '🌙',
  '🍄',
  '🔥',
  '🪐',
  '🏔️',
  '🐝',
  '🫧',
]

/** Muted avatar gradients built from the Friender palette. */
export const AVATAR_COLORS = [
  'from-[#4a7a9e] to-[#3b6382]',
  'from-[#38a169] to-[#2f855a]',
  'from-[#718096] to-[#4a5568]',
  'from-[#2d3748] to-[#1a202c]',
  'from-[#63b3ed] to-[#4a7a9e]',
  'from-[#68d391] to-[#38a169]',
  'from-[#a0aec0] to-[#718096]',
  'from-[#e53e3e] to-[#c53030]',
]

export const RADIUS_OPTIONS = [1000, 2000, 3000, 5000, 8000, 12000, 20000]
