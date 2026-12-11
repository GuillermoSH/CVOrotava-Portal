"use client";

import { motion } from "framer-motion";
import { Home, ListChecks, Shirt, Users, Wallet } from "lucide-react";
import Link from "next/link";

import { useDashboardNavigation } from "@/components/layout/DashboardNavigation";
import { appRoutes } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function SidebarNav({
  homeHref,
  collapsed = false,
  variant = "sidebar",
}: {
  homeHref: string;
  collapsed?: boolean;
  variant?: "sidebar" | "dock";
}) {
  const { visiblePath: pathname } = useDashboardNavigation();
  const homeActive = pathname === homeHref || pathname.startsWith(`${homeHref}/`);
  const showAdminNav = homeHref === appRoutes.admin;
  const clothingActive =
    pathname === appRoutes.clothing.hub || pathname.startsWith(`${appRoutes.clothing.hub}/`);
  /** «Plantilla» reúne jugadores, entrenadores y solicitudes. */
  const rosterActive = [appRoutes.players.list, appRoutes.coaches.list, appRoutes.signups, appRoutes.accounts].some(
    (list) => pathname === list || pathname.startsWith(`${list}/`),
  );
  const paymentsActive =
    pathname === appRoutes.payments.list || pathname.startsWith(`${appRoutes.payments.list}/`);
  const tasksActive = pathname === appRoutes.tasks || pathname.startsWith(`${appRoutes.tasks}/`);

  const items = [
    {
      href: homeHref,
      label: "Inicio",
      icon: Home,
      active: homeActive && !clothingActive && !rosterActive && !paymentsActive && !tasksActive,
    },
    ...(showAdminNav
      ? [
          {
            href: appRoutes.tasks,
            label: "Tareas",
            icon: ListChecks,
            active: tasksActive,
          },
          {
            href: appRoutes.players.list,
            label: "Plantilla",
            icon: Users,
            active: rosterActive,
          },
          {
            href: appRoutes.payments.list,
            label: "Pagos",
            icon: Wallet,
            active: paymentsActive,
          },
          {
            href: appRoutes.clothing.hub,
            label: "Ropa",
            icon: Shirt,
            active: clothingActive,
          },
        ]
      : []),
  ];

  if (variant === "dock") {
    return (
      <div className="flex h-full w-full items-stretch justify-around px-1">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            className={cn("dock-link", item.active && "dock-link--active")}
          >
            {item.active ? (
              <motion.span
                layoutId="dock-active"
                className="dock-link__indicator"
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
            ) : null}
            <item.icon className="relative z-10 size-5 shrink-0" aria-hidden />
            <span className="relative z-10 truncate">{item.label}</span>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <nav aria-label="Principal" className={cn("-mx-0.5 overflow-x-clip px-0.5", collapsed ? "mt-0" : "mt-2")}>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "nav-link whitespace-nowrap",
                item.active && "nav-link--active",
                collapsed && "justify-center px-0 py-2.5",
              )}
            >
              {item.active ? (
                <motion.span
                  layoutId="sidebar-active"
                  className="nav-link__pill"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              ) : null}
              <item.icon
                className={cn(
                  "relative z-10 shrink-0",
                  collapsed ? "size-[1.125rem]" : "size-4",
                  item.active && "text-brand",
                )}
                aria-hidden
              />
              {collapsed ? (
                <span className="sr-only">{item.label}</span>
              ) : (
                <span className="relative z-10">{item.label}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
