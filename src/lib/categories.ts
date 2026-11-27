import {
  Briefcase,
  Bus,
  Coins,
  Gift,
  GraduationCap,
  HeartPulse,
  MoreHorizontal,
  Popcorn,
  ReceiptText,
  ShoppingBag,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { Category } from '../types'

interface CategoryMeta {
  icon: LucideIcon
  color: string
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  food: { icon: Utensils, color: '#F59E0B' },
  transport: { icon: Bus, color: '#0EA5E9' },
  education: { icon: GraduationCap, color: '#8B5CF6' },
  entertainment: { icon: Popcorn, color: '#EC4899' },
  shopping: { icon: ShoppingBag, color: '#F43F5E' },
  health: { icon: HeartPulse, color: '#14B8A6' },
  utilities: { icon: ReceiptText, color: '#6366F1' },
  other: { icon: MoreHorizontal, color: '#94A3B8' },
  salary: { icon: Wallet, color: '#10B981' },
  freelance: { icon: Briefcase, color: '#06B6D4' },
  investment: { icon: TrendingUp, color: '#3B82F6' },
  gift: { icon: Gift, color: '#F59E0B' },
  otherIncome: { icon: Coins, color: '#64748B' },
}

export function categoryMeta(category: string): CategoryMeta {
  return CATEGORY_META[category as Category] ?? CATEGORY_META.other
}

export function categoryColor(category: string): string {
  return categoryMeta(category).color
}
