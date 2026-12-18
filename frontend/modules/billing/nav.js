import { IcBudget, IcOrder, IcBill, IcFlow, IcBell, IcActivity, IcAlert } from '@/components/Icons';

/** Billing module — budgets, work orders, abstracts/RA bills, approval chain, notifications. */
export default {
  key: 'billing',
  label: 'Billing',
  items: [
    { href: '/budgets', label: 'Budget', icon: IcBudget, perm: ['budgets', 'view'] },
    { href: '/work-orders', label: 'Work Orders', icon: IcOrder, perm: ['work_orders', 'view'] },
    { href: '/bills', label: 'Bills & Abstract', icon: IcBill, perm: ['bills', 'view'] },
    { href: '/approvals', label: 'Approval Sequence', icon: IcFlow, perm: ['approval_flows', 'view'] },
    { href: '/notifications', label: 'Notifications', icon: IcBell, perm: ['notifications', 'view'] },
    { href: '/accounts-queue', label: 'Accounts Queue', icon: IcBill, perm: ['payments', 'view'] },
    { href: '/billing-delay', label: 'Delay Bill Report', icon: IcActivity, perm: ['bills', 'view'] },
    { href: '/instance-debits', label: 'Instance Debits', icon: IcAlert, perm: ['payments', 'create'] },
  ],
};
