import * as LucideIcons from 'lucide-react';

export function getLucideIcon(name) {
  if (!name) return null;
  return LucideIcons[name] || null;
}
