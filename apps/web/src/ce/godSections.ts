import { ScrollText } from 'lucide-react';
import type { GodSection } from '@/utils/godSections';
import GodAuditLogPage from '@/features/god/GodAuditLogPage';

// The core's god mode sections and the audit log of this fork. The hosted build returns the core's with its own
// added, such as billing, or with one replaced or left out.
export default function godSections(core: GodSection[]): GodSection[] {
  return [
    ...core,
    { slug: 'audit-log', group: 'security', icon: ScrollText, Component: GodAuditLogPage },
  ];
}
