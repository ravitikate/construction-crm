import { IcBudget, IcOrder, IcBill, IcFlow, IcActivity, IcAlert } from '@/components/Icons';

/** Separate sidebar sections for Budgets, Work Orders, and Billing. */
export default {
  key: 'billing',
  label: 'Billing',
  items: [
    { href: '/budgets', label: 'Budget', icon: IcBudget, perm: ['budgets', 'view'] },
    { href: '/work-orders', label: 'Work Orders', icon: IcOrder, perm: ['work_orders', 'view'] },
    {
      group: true, groupKey: 'billing-group', label: 'Billing', icon: IcBill,
      children: [
        { href: '/bills', label: 'Bills & Abstract', icon: IcBill, perm: ['bills', 'view'] },
        { href: '/approvals', label: 'Approval Sequence', icon: IcFlow, perm: ['approval_flows', 'view'] },
        { href: '/accounts-queue', label: 'Accounts Queue', icon: IcBill, perm: ['payments', 'view'] },
        { href: '/billing-delay', label: 'Delay Bill Report', icon: IcActivity, perm: ['bills', 'view'] },
        { href: '/instance-debits', label: 'Instance Debits', icon: IcAlert, perm: ['payments', 'create'] },
      ],
    },
  ],
};
