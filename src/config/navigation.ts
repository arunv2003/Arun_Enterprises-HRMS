export interface NavItem {
  id: string;
  label: string;
  href: string;
  moduleCode: string;
  iconName: string;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAVIGATION_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        href: '/dashboard',
        moduleCode: 'DASHBOARD',
        iconName: 'LayoutDashboard',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        href: '/notifications',
        moduleCode: 'NOTIFICATION',
        iconName: 'Bell',
      },
    ],
  },
  {
    id: 'organization',
    label: 'Organization',
    items: [
      {
        id: 'employees',
        label: 'Employees',
        href: '/employees',
        moduleCode: 'EMPLOYEE',
        iconName: 'Users',
      },
      {
        id: 'departments',
        label: 'Departments',
        href: '/departments',
        moduleCode: 'DEPARTMENT',
        iconName: 'Building2',
      },
      {
        id: 'designations',
        label: 'Designations',
        href: '/designations',
        moduleCode: 'DESIGNATION',
        iconName: 'Briefcase',
      },
      {
        id: 'branches',
        label: 'Branches',
        href: '/branches',
        moduleCode: 'BRANCH',
        iconName: 'MapPin',
      },
    ],
  },
  {
    id: 'time-attendance',
    label: 'Time & Leave',
    items: [
      {
        id: 'attendance',
        label: 'Attendance',
        href: '/attendance',
        moduleCode: 'ATTENDANCE',
        iconName: 'Clock',
      },
      {
        id: 'leaves',
        label: 'Leave Management',
        href: '/leaves',
        moduleCode: 'LEAVE',
        iconName: 'CalendarDays',
      },
      {
        id: 'shifts',
        label: 'Shifts',
        href: '/shifts',
        moduleCode: 'SHIFT',
        iconName: 'Timer',
      },
      {
        id: 'holidays',
        label: 'Holidays',
        href: '/holidays',
        moduleCode: 'HOLIDAY',
        iconName: 'CalendarCheck',
      },
    ],
  },
  {
    id: 'compensation',
    label: 'Payroll & Finance',
    items: [
      {
        id: 'payroll',
        label: 'Payroll',
        href: '/payroll',
        moduleCode: 'PAYROLL',
        iconName: 'Wallet',
      },
      {
        id: 'salary-structures',
        label: 'Salary Structures',
        href: '/salary-structures',
        moduleCode: 'SALARY_STRUCTURE',
        iconName: 'Layers',
      },
      {
        id: 'payslips',
        label: 'Payslips',
        href: '/payslips',
        moduleCode: 'PAYSLIP',
        iconName: 'FileText',
      },
      {
        id: 'expenses',
        label: 'Expenses',
        href: '/expenses',
        moduleCode: 'EXPENSE',
        iconName: 'Receipt',
      },
    ],
  },
  {
    id: 'talent',
    label: 'Talent & Operations',
    items: [
      {
        id: 'recruitment',
        label: 'Recruitment',
        href: '/recruitment',
        moduleCode: 'RECRUITMENT',
        iconName: 'UserPlus',
      },
      {
        id: 'performance',
        label: 'Performance',
        href: '/performance',
        moduleCode: 'PERFORMANCE',
        iconName: 'TrendingUp',
      },
      {
        id: 'training',
        label: 'Training',
        href: '/training',
        moduleCode: 'TRAINING',
        iconName: 'GraduationCap',
      },
      {
        id: 'assets',
        label: 'Assets',
        href: '/assets',
        moduleCode: 'ASSET',
        iconName: 'Laptop',
      },
    ],
  },
  {
    id: 'governance',
    label: 'Reports & Admin',
    items: [
      {
        id: 'reports',
        label: 'Reports & Analytics',
        href: '/reports',
        moduleCode: 'REPORT',
        iconName: 'BarChart3',
      },
      {
        id: 'users',
        label: 'User Management',
        href: '/users',
        moduleCode: 'USER',
        iconName: 'UserCog',
      },
      {
        id: 'roles',
        label: 'Roles & Permissions',
        href: '/roles',
        moduleCode: 'ROLE',
        iconName: 'ShieldCheck',
      },
      {
        id: 'company-settings',
        label: 'Company Settings',
        href: '/company-settings',
        moduleCode: 'COMPANY_SETTING',
        iconName: 'Settings',
      },
      {
        id: 'audit-logs',
        label: 'Audit Logs',
        href: '/audit-logs',
        moduleCode: 'AUDIT_LOG',
        iconName: 'History',
      },
    ],
  },
];
