import { IcSettings, IcRuler, IcBellRing, IcActivity, IcMail, IcBuilding, IcGrid, IcTree } from '@/components/Icons';

/**
 * Settings module — branding, dropdown masters, budget heads & WBS, display preferences,
 * notification configuration, email templates and the global activity log.
 * Its sidebar entries append into the core "Settings" group. Turning this
 * module off hides just these pages; Roles & Permissions and the Modules
 * manager stay available so an admin can switch the module back on.
 */
export default {
  key: 'settings',
  label: 'Settings module',
  items: [
    {
      group: true, groupKey: 'settings-group', label: 'Settings', icon: IcSettings, adminOnly: true,
      children: [
        { href: '/my-plan', label: 'My Plan & Invoices', icon: IcBuilding, adminOnly: true },
        { href: '/settings/landing-page', label: 'Landing Page', icon: IcGrid, perm: ['landing', 'manage'] },
        { href: '/settings/custom-dashboard', label: 'Custom Dashboard', icon: IcGrid, perm: ['custom_dashboard', 'manage'] },
        { href: '/settings/branding', label: 'Branding', icon: IcBuilding, perm: ['branding', 'manage'] },
        { href: '/settings/masters', label: 'Masters', icon: IcRuler, perm: ['masters', 'manage'] },
        { href: '/settings/wbs', label: 'Heads & WBS', icon: IcTree, perm: ['wbs', 'view'] },
        { href: '/settings/display', label: 'Display Settings', icon: IcSettings, perm: ['display_settings', 'manage'] },
        { href: '/settings/notifications', label: 'Notification Settings', icon: IcBellRing, perm: ['notification_settings', 'manage'] },
        { href: '/settings/email-templates', label: 'Email Templates', icon: IcMail, perm: ['email_templates', 'manage'] },
        { href: '/settings/activity-log', label: 'Activity Log', icon: IcActivity, perm: ['activity_logs', 'view'] },
      ],
    },
  ],
};
