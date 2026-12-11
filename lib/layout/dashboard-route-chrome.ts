import { appRoutes } from "@/lib/constants";
import { formatSeasonShort, getCurrentSeason } from "@/lib/season";

/**
 * Cromado estático por ruta del dashboard.
 * Al añadir una página nueva: registra aquí título/atrás/tipo de skeleton
 * y envuelve solo los datos con `<DashboardPage>` si el título o las acciones
 * dependen de la carga.
 */
export type DashboardSkeletonKind =
  | "admin"
  | "hub"
  | "players"
  | "tasks"
  | "player-form"
  | "player-detail"
  | "coaches"
  | "accounts"
  | "coach-form"
  | "deliveries"
  | "products"
  | "clothing-products"
  | "payments"
  | "fees"
  | "reminders"
  | "serigraphy"
  | "control"
  | "control-overdue"
  | "control-matricula"
  | "control-unassigned"
  | "control-overpaid"
  | "warehouse"
  | "locations"
  | "orders"
  | "order-form"
  | "order-detail"
  | "parents"
  | "profile";

export type DashboardRouteChrome = {
  title: string;
  subtitle?: string;
  back?: { href: string; label: string };
  sticky?: boolean | "tall" | "bulk";
  /** La página pinta su propia cabecera (p. ej. barra fija con acciones): el shell no la repite. */
  hideHeader?: boolean;
  /** En escritorio la página ocupa justo la altura disponible y el contenido scrollea dentro. */
  fill?: boolean;
  skeleton: DashboardSkeletonKind;
  action?: { href: string; label: string };
};

export function getDashboardRouteChrome(pathname: string): DashboardRouteChrome | null {
  if (pathname === appRoutes.admin) {
    return {
      title: "Resumen del club",
      subtitle: "Lo pendiente en pagos, jugadores y ropa.",
      skeleton: "admin",
    };
  }

  if (pathname === appRoutes.tasks) {
    return {
      title: "Tareas",
      subtitle: "Lo que hay que hacer en el club. Marca cada una al terminarla.",
      skeleton: "tasks",
    };
  }

  if (pathname === appRoutes.players.new) {
    return {
      title: "Nuevo jugador",
      subtitle:
        "Ficha de la temporada. El equipo es el principal; las convocatorias a otras categorías no se anotan aquí.",
      back: { href: appRoutes.players.list, label: "Jugadores" },
      sticky: true,
      // La barra de la ficha hace de cabecera; con las dos, la barra tapaba el subtítulo.
      hideHeader: true,
      skeleton: "player-form",
    };
  }

  if (pathname === appRoutes.players.list) {
    return {
      title: "Plantilla",
      subtitle: `Plantilla ${formatSeasonShort(getCurrentSeason())}. Equipo principal, trámites y contacto familiar.`,
      sticky: "bulk",
      skeleton: "players",
      action: { href: appRoutes.players.new, label: "Nuevo jugador" },
    };
  }

  if (pathname.startsWith(`${appRoutes.players.list}/`)) {
    return {
      title: "Ficha del jugador",
      back: { href: appRoutes.players.list, label: "Jugadores" },
      sticky: true,
      hideHeader: true,
      skeleton: "player-detail",
    };
  }

  if (pathname === appRoutes.coaches.list) {
    return {
      title: "Plantilla",
      subtitle: "Entrenadores del club: contacto, documentación y nivel.",
      sticky: true,
      skeleton: "coaches",
    };
  }

  if (pathname === appRoutes.coaches.new) {
    return {
      title: "Nuevo entrenador",
      subtitle: "Una ficha por persona, válida para todas las temporadas.",
      back: { href: appRoutes.coaches.list, label: "Entrenadores" },
      sticky: true,
      hideHeader: true,
      skeleton: "coach-form",
    };
  }

  if (pathname.startsWith(`${appRoutes.coaches.list}/`)) {
    return {
      title: "Ficha del entrenador",
      back: { href: appRoutes.coaches.list, label: "Entrenadores" },
      sticky: true,
      hideHeader: true,
      skeleton: "coach-form",
    };
  }

  if (pathname === appRoutes.signups) {
    return {
      title: "Plantilla",
      subtitle: "Solicitudes de inscripción que llegan desde la web.",
      skeleton: "accounts",
    };
  }

  if (pathname === appRoutes.accounts) {
    return {
      title: "Plantilla",
      subtitle: "Cuentas con acceso y a qué ficha corresponde cada una.",
      skeleton: "accounts",
    };
  }

  if (pathname === appRoutes.payments.list) {
    return {
      title: "Pagos",
      subtitle:
        "Anota pagos ya recibidos (transferencia o efectivo) y consulta qué le falta a cada jugador.",
      fill: true,
      skeleton: "payments",
    };
  }

  if (pathname === appRoutes.payments.fees) {
    return {
      title: "Tarifas",
      subtitle: "Matrícula, equipación, pago único y mensualidades por temporada y categoría.",
      back: { href: appRoutes.payments.list, label: "Pagos" },
      skeleton: "fees",
    };
  }

  if (pathname === appRoutes.payments.control) {
    return {
      title: "Control económico",
      subtitle: "Cobrado, vencido y lo que hay que revisar en los cobros de la temporada.",
      back: { href: appRoutes.payments.list, label: "Pagos" },
      skeleton: "control",
    };
  }

  const controlBack = { href: appRoutes.payments.control, label: "Control económico" };
  if (pathname === appRoutes.payments.controlOverdue) {
    return {
      title: "Vencidos sin cobrar",
      subtitle: "Quién debe qué: atrasados primero, luego lo vencido este mes.",
      back: controlBack,
      skeleton: "control-overdue",
    };
  }
  if (pathname === appRoutes.payments.controlMatricula) {
    return {
      title: "Matrículas pendientes",
      subtitle: "Jugadores activos con la matrícula sin cobrar.",
      back: controlBack,
      skeleton: "control-matricula",
    };
  }
  if (pathname === appRoutes.payments.controlUnassigned) {
    return {
      title: "Cobros sin concepto",
      subtitle: "Cobros que no cierran ninguna tarifa: repetidos, asignables o por revisar.",
      back: controlBack,
      skeleton: "control-unassigned",
    };
  }
  if (pathname === appRoutes.payments.controlOverpaid) {
    return {
      title: "Cobrado de más",
      subtitle: "Conceptos cobrados por encima de la tarifa: duplicados e importes de más.",
      back: controlBack,
      skeleton: "control-overpaid",
    };
  }

  if (pathname === appRoutes.payments.reminders) {
    return {
      title: "Avisos de pago",
      subtitle: "Qué correos no han llegado, la lista para WhatsApp y cada envío a las familias.",
      back: { href: appRoutes.payments.list, label: "Pagos" },
      skeleton: "reminders",
    };
  }

  if (pathname === appRoutes.payments.remindersControl) {
    return {
      title: "Control de avisos",
      subtitle: "Qué se ha enviado, qué ha rebotado, quién no tiene destino y cuándo toca el siguiente aviso.",
      back: { href: appRoutes.payments.reminders, label: "Avisos de pago" },
      skeleton: "reminders",
    };
  }

  if (pathname === appRoutes.clothing.hub) {
    return {
      title: "Ropa",
      subtitle: "Del proveedor al jugador: qué hay en cada punto y qué toca hacer.",
      skeleton: "hub",
    };
  }

  if (pathname === appRoutes.clothing.deliveries || pathname === "/admin/ropa/almacen/entregas") {
    return {
      title: "Entregas",
      subtitle: "Registra entrega al jugador y consulta historial.",
      sticky: "tall",
      skeleton: "deliveries",
    };
  }

  if (pathname === appRoutes.clothing.products) {
    return {
      title: "Prendas",
      subtitle: "Catálogo del club. Activas = disponibles en pedidos.",
      sticky: true,
      skeleton: "clothing-products",
    };
  }

  if (pathname === appRoutes.clothing.warehouse) {
    return {
      title: "Almacén",
      subtitle: "Stock por caja. Busca prenda, talla o dorsal.",
      sticky: true,
      skeleton: "warehouse",
    };
  }

  if (pathname === appRoutes.clothing.serigraphy) {
    return {
      title: "Serigrafía",
      subtitle: "Qué falta por personalizar, qué está fuera y qué ha vuelto.",
      sticky: true,
      skeleton: "serigraphy",
    };
  }

  if (pathname === appRoutes.clothing.addStock) {
    return {
      title: "Carga por lote",
      subtitle: "Componer tallas o dorsales de una prenda y confirmar.",
      back: { href: appRoutes.clothing.warehouse, label: "Almacén" },
      sticky: true,
      skeleton: "warehouse",
    };
  }

  if (pathname === appRoutes.clothing.locations) {
    return {
      title: "Cajas",
      subtitle: "Códigos de caja; armario opcional para agrupar.",
      back: { href: appRoutes.clothing.warehouse, label: "Almacén" },
      skeleton: "locations",
    };
  }

  if (pathname === appRoutes.clothing.newOrder) {
    return {
      title: "Nuevo pedido",
      subtitle: "Borrador con prenda, talla y cantidad.",
      back: { href: appRoutes.clothing.orders, label: "Pedidos" },
      sticky: true,
      skeleton: "order-form",
    };
  }

  if (pathname === appRoutes.clothing.orders) {
    return {
      title: "Pedidos",
      subtitle: "Compras a proveedor y lo que va llegando de cada una.",
      sticky: true,
      skeleton: "orders",
      action: { href: appRoutes.clothing.newOrder, label: "Nuevo pedido" },
    };
  }

  if (pathname.startsWith(`${appRoutes.clothing.orders}/`)) {
    return {
      title: "Pedido",
      back: { href: appRoutes.clothing.orders, label: "Pedidos" },
      sticky: true,
      skeleton: "order-detail",
    };
  }

  if (pathname === appRoutes.parents) {
    return {
      title: "Tu familia",
      subtitle: "Consulta cuotas anotadas y reservas de equipación cuando conectemos los datos.",
      skeleton: "parents",
    };
  }

  if (pathname === appRoutes.profile) {
    return {
      title: "Tu perfil",
      subtitle: "Aquí podrás consultar tus datos de cuenta cuando conectemos Supabase.",
      skeleton: "profile",
    };
  }

  return null;
}

export function getDashboardFrameClassName(chrome: DashboardRouteChrome | null) {
  const base = getBaseFrameClassName(chrome);
  return chrome?.fill ? `${base} md:h-full md:min-h-0` : base;
}

function getBaseFrameClassName(chrome: DashboardRouteChrome | null) {
  if (chrome?.sticky === "bulk") {
    return "clothing-page-with-sticky clothing-page-with-sticky--bulk flex flex-col gap-4";
  }
  if (chrome?.sticky === "tall") {
    return "clothing-page-with-sticky clothing-page-with-sticky--tall flex flex-col gap-4";
  }
  if (chrome?.sticky) {
    return "clothing-page-with-sticky flex flex-col gap-4";
  }
  if (chrome?.skeleton === "hub" || chrome?.skeleton === "admin") {
    return "flex flex-col gap-6";
  }
  return "flex flex-col gap-4";
}
