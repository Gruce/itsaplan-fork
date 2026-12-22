import type { Locale } from '@/i18n/locales';
import type { MessageTree } from '@/i18n/messages';
import en from './messages/en.json';

// The messages of what this fork adds: `cloudMessages` is its English, merged into the
// catalogue the keys are typed against, and `loadCloudMessages` returns the same keys in
// another language, or none where they are not translated and show in English.
export const cloudMessages = en;

export async function loadCloudMessages(locale: Locale): Promise<MessageTree> {
  return locale === 'ar' ? (await import('./messages/ar.json')).default : {};
}
