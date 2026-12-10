"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NAV_ITEMS } from "@/config/navigation";
import { useStorageStatus } from "@/hooks/use-storage-status";
import { cn } from "@/lib/utils";
import { SidebarBrand, SidebarNav } from "./app-sidebar";
import { StatusBar } from "./status-bar";
import { ThemeToggle } from "./theme-toggle";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const storage = useStorageStatus();
  const current = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "bg-sidebar hidden shrink-0 flex-col border-r transition-[width] duration-150 md:flex",
            collapsed ? "w-14" : "w-56",
          )}
        >
          <SidebarBrand collapsed={collapsed} />
          <SidebarNav collapsed={collapsed} />
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className={cn("w-full justify-start", collapsed && "justify-center")}
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
              {!collapsed && "Collapse"}
            </Button>
          </div>
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="bg-sidebar p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">SQL Studio pages</SheetDescription>
            <SidebarBrand />
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </Button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{current?.label ?? "SQL Studio"}</p>
              {current && (
                <p className="text-muted-foreground hidden truncate text-xs sm:block">
                  {current.description}
                </p>
              )}
            </div>
            <ThemeToggle />
          </header>
          {storage.status === "unavailable" && (
            <div
              role="status"
              className="border-warning/50 bg-warning/10 border-b px-4 py-1.5 text-xs"
            >
              Browser storage is unavailable ({storage.error}). You can keep working, but snippets,
              tabs and projects will not be saved.
            </div>
          )}
          <main id="main" className="min-h-0 flex-1 overflow-auto">
            {children}
          </main>
        </div>
      </div>
      <StatusBar />
    </div>
  );
}
