'use client';

import { ClipboardListIcon } from '@animateicons/react/lucide/clipboard-list-icon';
import { useTranslations } from 'next-intl';
import type { HomeMenu, HomeSection, HomeSections } from '@/utils/homeSections';
import SettingsFormsRequestsPreview from '@/features/settings/components/forms/SettingsFormsRequestsPreview';

// The core's menu, with a preview of the requests of the workspace's projects on the rail after the
// inbox. The workflows are set up in each project, so the menu lists none.
export default function useHomeSections(core: HomeMenu): HomeSections {
  const tNav = useTranslations('nav');
  const sections = insertAfter(core.sections, 'inbox', {
    slug: 'requests',
    label: tNav('allRequests'),
    icon: ClipboardListIcon,
    Component: SettingsFormsRequestsPreview,
  });
  return { ...core, sections, pending: false };
}

function insertAfter(sections: HomeSection[], slug: string, section: HomeSection) {
  const at = sections.findIndex((one) => one.slug === slug) + 1;
  return [...sections.slice(0, at), section, ...sections.slice(at)];
}
