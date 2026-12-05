"use client";

import { ChevronRight, LayoutGrid, Shirt } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { appRoutes } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** El circuito de la ropa, en el orden en que la recorre una caja: del proveedor al jugador. */
const STEPS = [
  { href: appRoutes.clothing.orders, label: "Pedidos", where: "Proveedor" },
  { href: appRoutes.clothing.serigraphy, label: "Serigrafía", where: "Personalizar" },
  { href: appRoutes.clothing.warehouse, label: "Almacén", where: "Cajas del club" },
  { href: appRoutes.clothing.deliveries, label: "Entregas", where: "Jugadores" },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Navegación de ropa como el circuito: Pedidos › Serigrafía › Almacén › Entregas, numerados y con
 * flechas. A los lados, el inicio (mapa del circuito) y el catálogo de prendas, que no son pasos.
 * En móvil se desplaza en horizontal y quita el «dónde».
 */
export function ClothingBoardNav({ pathname: pathnameOverride }: { pathname?: string } = {}) {
  const currentPathname = usePathname();
  // Durante el skeleton de navegación se marca ya la sección de destino.
  const pathname = pathnameOverride ?? currentPathname;
  const homeActive = pathname === appRoutes.clothing.hub;
  const catalogActive = isActive(pathname, appRoutes.clothing.products);
  const navRef = useRef<HTMLElement>(null);

  // En móvil la barra se desplaza: deja a la vista la sección en la que estás.
  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <nav ref={navRef} className="ropa-flow-nav" aria-label="Circuito de la ropa">
      <Link
        href={appRoutes.clothing.hub}
        className={cn("ropa-flow-nav__side", homeActive && "ropa-flow-nav__side--active")}
        aria-current={homeActive ? "page" : undefined}
        aria-label="Inicio de ropa"
      >
        <LayoutGrid className="size-4" aria-hidden />
        <span className="ropa-flow-nav__side-label">Inicio</span>
      </Link>

      <ol className="ropa-flow-nav__steps">
        {STEPS.map((step, index) => {
          const active = isActive(pathname, step.href);
          return (
            <li key={step.href} className="ropa-flow-nav__item">
              {index > 0 ? <ChevronRight className="ropa-flow-nav__arrow" aria-hidden /> : null}
              <Link
                href={step.href}
                className={cn("ropa-flow-step", active && "ropa-flow-step--active")}
                aria-current={active ? "page" : undefined}
              >
                <span className="ropa-flow-step__n" aria-hidden>
                  {index + 1}
                </span>
                <span className="ropa-flow-step__text">
                  <span className="ropa-flow-step__label">{step.label}</span>
                  <span className="ropa-flow-step__where">{step.where}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      <Link
        href={appRoutes.clothing.products}
        className={cn("ropa-flow-nav__side", catalogActive && "ropa-flow-nav__side--active")}
        aria-current={catalogActive ? "page" : undefined}
        aria-label="Prendas (catálogo)"
      >
        <Shirt className="size-4" aria-hidden />
        <span className="ropa-flow-nav__side-label">Prendas</span>
      </Link>
    </nav>
  );
}

/**
 * Marco de las pantallas de ropa: el circuito arriba y la página debajo. Lo usan el layout de ropa
 * y el skeleton de navegación, para que la barra no desaparezca al cambiar de sección.
 */
export function ClothingBoard({ pathname, children }: { pathname?: string; children: ReactNode }) {
  return (
    <div className="ropa-board flex flex-col gap-4 md:gap-5">
      <ClothingBoardNav pathname={pathname} />
      {children}
    </div>
  );
}
