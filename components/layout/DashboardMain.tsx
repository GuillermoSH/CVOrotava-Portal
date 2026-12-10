"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { ClothingBoard } from "@/components/clothing/ClothingBoardNav";
import { useDashboardNavigation } from "@/components/layout/DashboardNavigation";
import { useDashboardChromeOverride } from "@/components/layout/DashboardPage";
import { PageHeader } from "@/components/layout/PageHeader";
import { RosterTabs } from "@/components/layout/RosterTabs";
import {
  AdminPendingActions,
  FeesPendingActions,
  RemindersPendingActions,
  DashboardBodySkeleton,
  PlayersPendingToolbar,
} from "@/components/shared/skeletons";
import { appRoutes } from "@/lib/constants";
import {
  getDashboardFrameClassName,
  getDashboardRouteChrome,
} from "@/lib/layout/dashboard-route-chrome";

function isClothingPath(pathname: string) {
  return pathname === appRoutes.clothing.hub || pathname.startsWith(`${appRoutes.clothing.hub}/`);
}

export function DashboardMain({ children }: { children: React.ReactNode }) {
  const { pathname, visiblePath, navigating, showPending } = useDashboardNavigation();
  const override = useDashboardChromeOverride()?.override ?? null;
  const mainRef = useRef<HTMLElement>(null);

  const chromePath = showPending ? visiblePath : pathname;
  const routeChrome = getDashboardRouteChrome(chromePath);
  const activeOverride = showPending ? null : override;

  const title = activeOverride?.title ?? routeChrome?.title;
  const subtitle = activeOverride?.subtitle ?? routeChrome?.subtitle;
  const back = activeOverride?.back ?? routeChrome?.back;
  const topActions = activeOverride?.topActions;
  const actions =
    activeOverride && activeOverride.actions !== undefined
      ? activeOverride.actions
      : routeChrome?.skeleton === "players" ? (
        <PlayersPendingToolbar />
      ) : routeChrome?.skeleton === "admin" ? (
        <AdminPendingActions />
      ) : routeChrome?.skeleton === "fees" ? (
        <FeesPendingActions />
      ) : routeChrome?.skeleton === "reminders" ? (
        <RemindersPendingActions />
      ) : routeChrome?.action ? (
          <div className="clothing-toolbar hidden md:flex">
            <Link href={routeChrome.action.href} className="btn-primary">
              {routeChrome.action.label}
            </Link>
          </div>
        ) : undefined;

  useEffect(() => {
    if (!showPending) return;
    mainRef.current?.scrollTo({ top: 0 });
  }, [showPending, visiblePath]);

  return (
    <>
      {navigating ? (
        <div className="nav-progress" aria-hidden>
          <span className="nav-progress__bar" />
        </div>
      ) : null}
      <main
        id="dashboard-main"
        ref={mainRef}
        className="scrollbar-hidden flex-1 overflow-auto px-4 py-4 pb-[calc(var(--shell-dock-offset)+0.5rem)] md:px-6 md:pb-[calc(var(--shell-dock-offset)+0.5rem)] lg:py-6 lg:pb-6"
        aria-busy={navigating}
      >
        <div className={getDashboardFrameClassName(routeChrome)}>
          {title && !routeChrome?.hideHeader ? (
            <PageHeader title={title} subtitle={subtitle} back={back} actions={actions} topActions={topActions} />
          ) : null}
          <RosterTabs pathname={chromePath} />
          {showPending ? (
            isClothingPath(chromePath) ? (
              // El skeleton sustituye también al layout de ropa: se repinta su marco para que el circuito no parpadee.
              <ClothingBoard pathname={chromePath}>
                <DashboardBodySkeleton kind={routeChrome?.skeleton} action={routeChrome?.action} />
              </ClothingBoard>
            ) : (
              <DashboardBodySkeleton kind={routeChrome?.skeleton} action={routeChrome?.action} />
            )
          ) : (
            children
          )}
        </div>
      </main>
    </>
  );
}
