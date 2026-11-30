import {
  Coffee,
  Compass,
  Crown,
  Flame,
  Leaf,
  Moon,
  Mountain,
  Shield,
  Sparkles,
  Star,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { CrewderBadgeId } from './types'

export interface BadgeOption {
  id: CrewderBadgeId
  label: string
  icon: LucideIcon
  /** Tailwind gradient utilities kept inside the Friender palette. */
  tile: string
}

export const CREWDER_BADGES: BadgeOption[] = [
  { id: 'leaf', label: 'Leaf', icon: Leaf, tile: 'from-[#526347] to-[#3d4a35]' },
  { id: 'flame', label: 'Flame', icon: Flame, tile: 'from-[#c05621] to-[#9b2c2c]' },
  { id: 'star', label: 'Star', icon: Star, tile: 'from-[#d69e2e] to-[#b7791f]' },
  { id: 'moon', label: 'Moon', icon: Moon, tile: 'from-[#4a7a9e] to-[#2d3748]' },
  { id: 'bolt', label: 'Bolt', icon: Zap, tile: 'from-[#d69e2e] to-[#4a7a9e]' },
  { id: 'wave', label: 'Wave', icon: Waves, tile: 'from-[#38a169] to-[#2c7a7b]' },
  { id: 'peak', label: 'Peak', icon: Mountain, tile: 'from-[#718096] to-[#2d3748]' },
  { id: 'coffee', label: 'Coffee', icon: Coffee, tile: 'from-[#a07855] to-[#6b5340]' },
  { id: 'compass', label: 'Compass', icon: Compass, tile: 'from-[#4a7a9e] to-[#3d4a35]' },
  { id: 'spark', label: 'Spark', icon: Sparkles, tile: 'from-[#805ad5] to-[#4a7a9e]' },
  { id: 'shield', label: 'Shield', icon: Shield, tile: 'from-[#38a169] to-[#276749]' },
  { id: 'crown', label: 'Crown', icon: Crown, tile: 'from-[#d69e2e] to-[#975a16]' },
]

export function badgeOption(id: CrewderBadgeId | '') {
  return CREWDER_BADGES.find((badge) => badge.id === id) ?? null
}

export const DEFAULT_CREWDER_AVATAR = '/no-crewder-pfp.svg'
