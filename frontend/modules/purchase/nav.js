import { IcCart } from '@/components/Icons';

/** Purchase module — purchase orders (PO), a separate module from Billing. */
export default {
  key: 'purchase',
  label: 'Purchase',
  items: [
    { href: '/purchase-orders', label: 'Purchase Orders', icon: IcCart, perm: ['purchase_orders', 'view'] },
  ],
};
