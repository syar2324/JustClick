import * as Icons from 'lucide-react';

export function AgentIcon({ iconName, size = 20, className = '' }) {
  const Icon = Icons[iconName] || Icons.Bot;
  return <Icon size={size} className={className} />;
}
