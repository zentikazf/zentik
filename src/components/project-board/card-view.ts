// Pure view model of the project board cards and columns. No React, no runtime imports:
// `tests/project-board-card.test.cjs` loads it directly.
import type { ChipColor } from '@/components/base/badges/chip';

const PRIORITY: Record<string, { color: ChipColor; label: string }> = {
  LOW: { color: 'lime', label: 'Baja' },
  MEDIUM: { color: 'yellow', label: 'Media' },
  HIGH: { color: 'orange', label: 'Alta' },
  URGENT: { color: 'rose', label: 'Urgente' },
};

export function priorityChip(priority: string) {
  return PRIORITY[priority] ?? PRIORITY.MEDIUM;
}

/** `dueDate` is a date without time (stored at UTC midnight); `today` is the Paraguay day key. */
export function dueText(dueDate: string | null | undefined, status: string | undefined, today: string) {
  if (!dueDate) return null;
  const day = dueDate.slice(0, 10);
  const short = `${day.slice(8, 10)}.${day.slice(5, 7)}`;
  if (status === 'DONE' || status === 'CANCELLED') return short;
  const days = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  if (days < 0) return `Venció ${short}`;
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Vence mañana';
  return short;
}

/** How the due label is coloured, as in the mockup: overdue in rose, due today or tomorrow in orange. */
export function dueTone(text: string | null): 'overdue' | 'soon' | null {
  if (!text) return null;
  if (text.startsWith('Venció')) return 'overdue';
  return text.startsWith('Vence') ? 'soon' : null;
}

export function approvalText(status: string | undefined, rejections = 0) {
  if (status !== 'IN_REVIEW') return null;
  if (!rejections) return 'Para aprobar';
  return `Para aprobar · rechazada ${rejections} ${rejections === 1 ? 'vez' : 'veces'}`;
}

export function ticketCode(ticket: { id: string; ticketNumber: string | null } | null | undefined) {
  if (!ticket) return null;
  return `#${ticket.ticketNumber || ticket.id.slice(-6).toUpperCase()}`;
}

/** Columns keep their user-chosen hex colour; BoardUI chips come in a fixed palette, so pick by hue. */
export function columnChipColor(hex: string | undefined): ChipColor {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex || '#6366f1');
  if (!match) return 'soft';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta < 0.2) return 'soft';
  const sextant = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const hue = (sextant * 60 + 360) % 360;
  if (hue < 15 || hue >= 310) return 'rose';
  if (hue < 40) return 'orange';
  if (hue < 65) return 'yellow';
  if (hue < 170) return 'lime';
  if (hue < 200) return 'cyan';
  if (hue < 250) return 'blue';
  return 'purple';
}

const fold = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function matchesSearch(
  task: { title: string; ticket?: { id: string; ticketNumber: string | null } | null },
  query: string,
) {
  const needle = fold(query.trim());
  if (!needle) return true;
  return fold(`${task.title} ${ticketCode(task.ticket) ?? ''}`).includes(needle);
}

const AVATAR_COLORS = ['blue', 'lime', 'pink'] as const;

/** Stable tint per person, like the mockup's avatars. */
export function avatarColor(id: string) {
  let sum = 0;
  for (const char of id) sum += char.charCodeAt(0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}
