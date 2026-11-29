import React from 'react'
import { ChevronRight } from 'lucide-react'
import Navbar from '../components/common/layout/navbar'
import { 
  Sidebar, 
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
} from '../components/ui/sidebar'
import {
  Sheet,
  SheetContent
} from '../components/ui/sheet'
import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { sidebarMenus, type SidebarMenu as SidebarMenuConfig } from '@/config/navigation'
import { cn } from '@/lib/utils'

// Keep the mobile sheet below the navbar
const sheetOverlayStyles = `
  [data-slot="sheet-overlay"] {
    top: 65px !important;
    height: calc(100vh - 65px) !important;
  }
`

function SidebarNavItem({
  menu,
  pathname,
  onNavigate,
}: {
  menu: SidebarMenuConfig
  pathname: string
  onNavigate: () => void
}) {
  const hasChildren = Boolean(menu.children?.length)
  const parentActive = menu.match ? menu.match(pathname) : false
  const [open, setOpen] = React.useState(parentActive)

  React.useEffect(() => {
    if (parentActive) setOpen(true)
  }, [parentActive])

  if (!hasChildren) {
    const active = pathname === menu.href || pathname.startsWith(`${menu.href}/`)
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          render={<NavLink to={menu.href} onClick={onNavigate} />}
          isActive={active}
        >
          <menu.icon />
          <span>{menu.label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    )
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <menu.icon />
        <span>{menu.label}</span>
        <ChevronRight className={cn('ml-auto transition-transform', open && 'rotate-90')} />
      </SidebarMenuButton>
      {open ? (
        <SidebarMenuSub>
          {menu.children?.map((child) => {
            const active = child.match ? child.match(pathname) : pathname === child.href
            return (
              <SidebarMenuSubItem key={child.key}>
                <SidebarMenuSubButton
                  render={<NavLink to={child.href} end onClick={onNavigate} />}
                  isActive={active}
                >
                  <span>{child.label}</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            )
          })}
        </SidebarMenuSub>
      ) : null}
    </SidebarMenuItem>
  )
}

const DashboardLayout = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false)
  const { pathname } = useLocation()

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen(!isMobileMenuOpen)
  }

  const closeMobileMenu = () => {
    setIsMobileMenuOpen(false)
  }

  // Sidebar Content Component (reusable for both desktop and mobile)
  const SidebarMenuContent = () => (
    <div className="h-full overflow-y-auto">
      <SidebarGroup>
        <SidebarGroupLabel>Platform</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {sidebarMenus.map((menu) => (
              <SidebarNavItem key={menu.key} menu={menu} pathname={pathname} onNavigate={closeMobileMenu} />
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </div>
  )

  return (
    <div className='flex flex-col h-screen w-full bg-[#fafafa] overflow-hidden'>
      {/* Custom styles for sheet overlay */}
      <style dangerouslySetInnerHTML={{ __html: sheetOverlayStyles }} />
      
      {/* Navbar - Always on top with highest z-index */}
      <div className='sticky top-0 z-[100] w-full bg-[#fafafa]'>
        <Navbar onMenuClick={toggleMobileMenu} />
      </div>
      
      {/* Main Content Area with Sidebar */}
      <SidebarProvider className='flex-1 min-h-0 overflow-hidden'>
        <div className='flex min-h-0 min-w-0 flex-1 relative'>
          {/* Desktop Sidebar - stays visible beside the page content */}
          <aside className="hidden h-full w-(--sidebar-width) shrink-0 md:flex">
            <Sidebar collapsible="none" className="h-full w-full border-r">
              <SidebarContent className="overflow-hidden">
                <SidebarMenuContent />
              </SidebarContent>
            </Sidebar>
          </aside>

          {/* Mobile Sidebar Sheet */}
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetContent side="left" className="flex !top-[65px] !h-[calc(100vh-65px)] w-64 flex-col overflow-hidden bg-sidebar p-0 text-sidebar-foreground">
              <SidebarMenuContent />
            </SheetContent>
          </Sheet>
          
          {/* Main Content - Scrollable content area */}
          <div className='h-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-white'>
            <Outlet />
          </div>
        </div>
      </SidebarProvider>
    </div>
  )
}

export default DashboardLayout