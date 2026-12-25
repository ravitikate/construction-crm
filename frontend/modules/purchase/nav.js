import { IcCart, IcOrder } from '@/components/Icons';

/** Purchase module — purchase orders (PO), grouped under the shared Order sidebar section. */
export default {
  key: 'purchase',
  label: 'Purchase',
  items: [
    {
      group: true, groupKey: 'order-group', label: 'Order', icon: IcOrder,
      children: [
        { href: '/purchase-orders', label: 'Purchase Orders', icon: IcCart, perm: ['purchase_orders', 'view'] },
      ],
    },
  ],
};
