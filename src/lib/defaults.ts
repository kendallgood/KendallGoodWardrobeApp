import type { Category, Occasion, Settings } from '../types'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'tops', name: 'Tops', slot: 'top', emoji: '👚', order: 0 },
  { id: 'bottoms', name: 'Bottoms', slot: 'bottom', emoji: '👖', order: 1 },
  { id: 'dresses', name: 'Dresses', slot: 'dress', emoji: '👗', order: 2 },
  { id: 'outerwear', name: 'Outerwear', slot: 'outerwear', emoji: '🧥', order: 3 },
  { id: 'shoes', name: 'Shoes', slot: 'shoes', emoji: '👠', order: 4 },
  { id: 'bags', name: 'Bags', slot: 'bag', emoji: '👜', order: 5 },
  { id: 'accessories', name: 'Accessories', slot: 'accessory', emoji: '🧣', order: 6 },
  { id: 'jewelry', name: 'Jewelry', slot: 'jewelry', emoji: '💍', order: 7 },
]

export const DEFAULT_OCCASIONS: Occasion[] = [
  { id: 'teaching', name: 'Teaching Day', emoji: '🍎', formality: [2, 4], order: 0, builtIn: true },
  { id: 'meetings', name: 'Meetings', emoji: '📋', formality: [3, 5], order: 1, builtIn: true },
  { id: 'field-trip', name: 'Field Trip', emoji: '🚌', formality: [1, 3], order: 2, builtIn: true },
  { id: 'spirit-day', name: 'Spirit Day', emoji: '🎉', formality: [1, 3], order: 3, builtIn: true },
  { id: 'work', name: 'Work', emoji: '💼', formality: [3, 4], order: 4, builtIn: true },
  { id: 'date-night', name: 'Date Night', emoji: '🌙', formality: [3, 5], order: 5, builtIn: true },
  { id: 'church', name: 'Church', emoji: '⛪', formality: [3, 5], order: 6, builtIn: true },
  { id: 'casual', name: 'Casual', emoji: '☕', formality: [1, 3], order: 7, builtIn: true },
  { id: 'formal', name: 'Formal', emoji: '🥂', formality: [4, 5], order: 8, builtIn: true },
  { id: 'workout', name: 'Workout', emoji: '🏃', formality: [1, 1], order: 9, builtIn: true },
  { id: 'travel', name: 'Travel', emoji: '✈️', formality: [1, 3], order: 10, builtIn: true },
]

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  categories: DEFAULT_CATEGORIES,
  occasions: DEFAULT_OCCASIONS,
  backupReminderDays: 14,
  currency: '$',
}

/** Emoji offered when creating a custom category or occasion. */
export const EMOJI_CHOICES = [
  '👚', '👕', '👖', '👗', '🧥', '👠', '👟', '👜', '🧣', '💍', '🕶️', '🧢',
  '🩳', '👔', '🥿', '🥾', '👒', '⌚', '🧦', '🩱', '🍎', '📋', '🚌', '🎉',
  '💼', '🌙', '⛪', '☕', '🥂', '🏃', '✈️', '🎂', '🎄', '🌸', '🏖️', '🎓',
]
