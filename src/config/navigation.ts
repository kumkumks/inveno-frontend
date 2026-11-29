import { Package, Share2, ShoppingCart, User, Users, Warehouse, type LucideIcon } from 'lucide-react'

export type SidebarChild = {
  key: string
  label: string
  href: string
  match?: (pathname: string) => boolean
}

export type SidebarMenu = {
  key: string
  label: string
  icon: LucideIcon
  href: string
  match?: (pathname: string) => boolean
  children?: SidebarChild[]
}

const isPurchaseListPath = (pathname: string) =>
  pathname === '/purchase-requests' ||
  pathname === '/purchase-add' ||
  (pathname.startsWith('/purchase-requests/') && !pathname.includes('/quotes'))

const isPurchaseQuotesPath = (pathname: string) =>
  (pathname.startsWith('/request-quotes') || pathname.includes('/quotes')) && !pathname.includes('/orders')

const isPurchaseOrdersPath = (pathname: string) =>
  pathname.startsWith('/purchase-orders') || pathname.includes('/quotes/orders')

const isPurchaseReceiptsPath = (pathname: string) => pathname.startsWith('/purchase-receipts')

export const sidebarMenus: SidebarMenu[] = [
  {
    key: 'items',
    label: 'Items',
    icon: Package,
    href: '/items-list',
  },
  {
    key: 'purchases',
    label: 'Purchases',
    icon: ShoppingCart,
    href: '/purchase-requests',
    match: (pathname) =>
      isPurchaseListPath(pathname) ||
      isPurchaseQuotesPath(pathname) ||
      isPurchaseOrdersPath(pathname) ||
      isPurchaseReceiptsPath(pathname),
    children: [
      {
        key: 'purchase-requests',
        label: 'Purchase requests',
        href: '/purchase-requests',
        match: isPurchaseListPath,
      },
      {
        key: 'purchase-quotes',
        label: 'Purchase quotes',
        href: '/request-quotes',
        match: isPurchaseQuotesPath,
      },
      {
        key: 'purchase-orders',
        label: 'Purchase orders',
        href: '/purchase-orders',
        match: isPurchaseOrdersPath,
      },
      {
        key: 'purchase-receipts',
        label: 'Purchase receipts',
        href: '/purchase-receipts',
        match: isPurchaseReceiptsPath,
      },
    ],
  },
  {
    key: 'warehouses',
    label: 'Warehouse',
    icon: Warehouse,
    href: '/warehouses',
  },
  {
    key: 'spaces',
    label: 'Spaces',
    icon: Share2,
    href: '/spaces',
  },
  {
    key: 'vendors',
    label: 'Vendors',
    icon: Users,
    href: '/vendors',
  },
  {
    key: 'people',
    label: 'People',
    icon: User,
    href: '/people',
  },
]
