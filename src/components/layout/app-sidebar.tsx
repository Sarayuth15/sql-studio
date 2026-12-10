"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_ICON, APP_NAME, NAV_ITEMS, type NavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

const GROUPS: NavItem["group"][] = ["Workspace", "Tools", "Learn", "App"];

export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main navigation"
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-2 py-3"
    >
      {GROUPS.map((group) => (
        <div key={group} className="flex flex-col gap-0.5">
          {!collapsed && (
            <p className="text-muted-foreground px-2 pb-1 text-[11px] font-semibold tracking-wide uppercase">
              {group}
            </p>
          )}
          {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-ring flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none",
                  active && "bg-sidebar-accent text-foreground font-medium",
                  collapsed && "justify-center px-0",
                )}
              >
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-hidden
                />
                {collapsed ? (
                  <span className="sr-only">{item.label}</span>
                ) : (
                  <span className="truncate">{item.label}</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function SidebarBrand({ collapsed = false }: { collapsed?: boolean }) {
  const Icon = APP_ICON;
  return (
    <Link
      href="/"
      className={cn(
        "flex h-12 items-center gap-2 border-b px-4 font-semibold",
        collapsed && "justify-center px-0",
      )}
    >
      <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
        <Icon className="size-4" aria-hidden />
      </span>
      {!collapsed && <span>{APP_NAME}</span>}
      {collapsed && <span className="sr-only">{APP_NAME}</span>}
    </Link>
  );
}
