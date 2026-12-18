import { IcGavel } from '@/components/Icons';

/** Bidding module (scaffold) — tenders & bid comparison. Enable via config/modules.php + MODULE_FLAGS. */
export default {
  key: 'bidding',
  label: 'Bidding',
  items: [
    { href: '/bidding', label: 'Bids & Tenders', icon: IcGavel, perm: ['bids', 'view'] },
  ],
};
