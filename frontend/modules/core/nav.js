import { IcHome, IcFolder, IcUsers, IcBuilding, IcTruck, IcSettings, IcShield, IcGrid, IcBellRing } from '@/components/Icons';

/**
 * Core module — projects, towers, members, clients & vendors (the "employee/project" core).
 * The admin "Settings" group (Roles & Permissions, Modules manager) lives here because
 * both are core RBAC features that must stay reachable even when optional modules are off.
 * The Settings *module* (dropdown masters) appends its own child into the same group.
 */
export default {
  key: 'core',
  label: 'Core',
  items: [
    { href: '/dashboard', label: 'Dashboard', icon: IcHome, perm: ['dashboard', 'view'] },
    { href: '/projects', label: 'Projects & Towers', icon: IcFolder, perm: ['projects', 'view'] },
    { href: '/members', label: 'Members', icon: IcUsers, perm: ['members', 'view'] },
    { href: '/clients', label: 'Clients', icon: IcBuilding, perm: ['clients', 'view'] },
    { href: '/vendors', label: 'Vendors', icon: IcTruck, perm: ['vendors', 'view'] },
    { href: '/products', label: 'Products', icon: IcGrid, perm: ['products', 'view'] },
    { href: '/settings/custom-notifications', label: 'Notifications', icon: IcBellRing, perm: ['custom_notifications', 'view'] },
    { href: '/saas', label: 'SaaS Control', icon: IcShield, superAdminOnly: true },
    {
      group: true, groupKey: 'settings-group', label: 'Settings', icon: IcSettings, adminOnly: true,
      children: [
        { href: '/permissions', label: 'Roles & Permissions', icon: IcShield, perm: ['permissions', 'manage'], adminOnly: true },
        { href: '/settings/modules', label: 'Modules', icon: IcGrid, perm: ['modules', 'manage'] },
      ],
    },
  ],
};
