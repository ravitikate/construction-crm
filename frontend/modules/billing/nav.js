import { IcBudget, IcOrder, IcBill, IcFlow, IcActivity, IcAlert } from '@/components/Icons';

/** Organized sidebar sections: Estimate, Order, Billing, and Account. */
export default {
  key: 'billing',
  label: 'Billing',
  items: [
    {
      group: true, groupKey: 'estimate-group', label: 'Estimate', icon: IcBudget,
      children: [
        { href: '/budgets', label: 'Budget', icon: IcBudget, perm: ['budgets', 'view'] },
      ],
    },
    {
      group: true, groupKey: 'order-group', label: 'Order', icon: IcOrder,
      children: [
        { href: '/work-orders', label: 'Work Orders', icon: IcOrder, perm: ['work_orders', 'view'] },
      ],
    },
    {
      group: true, groupKey: 'billing-group', label: 'Billing', icon: IcBill,
      children: [
        { href: '/bills', label: 'Bills & Abstract', icon: IcBill, perm: ['bills', 'view'] },
        { href: '/approvals', label: 'Approval Sequence', icon: IcFlow, perm: ['approval_flows', 'view'] },
        { href: '/billing-delay', label: 'Delay Bill Report', icon: IcActivity, perm: ['bills', 'delay_report'] },
        { href: '/instance-debits', label: 'Instance Debits', icon: IcAlert, perm: ['instance_debits', 'view'] },
      ],
    },
    {
      group: true, groupKey: 'account-group', label: 'Account', icon: IcBill,
      children: [
        { href: '/accounts-queue', label: 'Accounts Queue', icon: IcBill, perm: ['payments', 'accounts_queue'] },
      ],
    },
  ],
};
