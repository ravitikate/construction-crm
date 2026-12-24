import { IcCalendar } from '@/components/Icons';

/** Planning module (scaffold) — project planning / scheduling. */
export default {
  key: 'planning',
  label: 'Planning',
  items: [
    { href: '/planning', label: 'Planning', icon: IcCalendar, perm: ['planning', 'view'] },
  ],
};
