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
        { href: '/settings/landing-page', label: 'Landing Page', icon: IcGrid, perm: ['landing', 'manage'] },
        { href: '/settings/branding', label: 'Branding', icon: IcBuilding, perm: ['permissions', 'manage'], adminOnly: true },
        { href: '/settings/masters', label: 'Masters', icon: IcRuler, perm: ['masters', 'manage'], adminOnly: true },
        { href: '/settings/wbs', label: 'Heads & WBS', icon: IcTree, perm: ['masters', 'manage'], adminOnly: true },
        { href: '/settings/display', label: 'Display Settings', icon: IcSettings, perm: ['permissions', 'manage'], adminOnly: true },
        { href: '/settings/notifications', label: 'Notification Settings', icon: IcBellRing, perm: ['permissions', 'manage'], adminOnly: true },
        { href: '/settings/email-templates', label: 'Email Templates', icon: IcMail, perm: ['permissions', 'manage'], adminOnly: true },
        { href: '/settings/activity-log', label: 'Activity Log', icon: IcActivity, perm: ['permissions', 'manage'], adminOnly: true },
      ],
    },
  ],
};
