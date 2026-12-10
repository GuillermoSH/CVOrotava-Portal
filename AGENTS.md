# CVOrotava Portal — contexto para agentes

## Producto

- Club **voleibol** Orotava (Tenerife).  
- Portal **bilingüe de contenido futuro**; UI y copy en **español** por defecto.  
- **Dos audiencias:** familias (`/parents`) y dirección (`/admin`).  
- **Pagos:** solo **anotación** en sistema (transferencia o efectivo); **no** pasarela de pago en web.  
- **Accesos:** sin registro público ni alta desde la app; cuentas las gestiona el club.  
- **Ropa:** reservas / catálogo (detalle en siguientes iteraciones).  
- **Ideas pendientes (no implementar hasta que se pida):** QR por caja en almacén — `.cursor/rules/clothing-qr-cajas.mdc`. Import Federación Canaria (preview→confirm) + traspaso batch equipos — `.cursor/rules/federation-import.mdc`.
- **Foto por jugador:** implementada (admin) — `.cursor/rules/player-photos.mdc`.

## Stack fijo

- Next.js **16** App Router, TypeScript, ESLint; `cacheComponents` + invalidación con `updateTag` donde aplique.  
- **Navegación Cache Components:** `cookies()` / `searchParams` / fetch sin cache **dentro de `<Suspense>`** (layouts auth) o `loading.tsx` del segmento. Preferir stream/cache a `export const instant = false` (solo opt-out temporal). Errores de este tipo → documentar en Notion *Errores conocidos*.  
- Tailwind **v4** + componentes club en `components/club/` (Base UI solo en menús).  
- **Supabase** (`@supabase/ssr` + `@supabase/supabase-js`).  
- **pnpm** para dependencias.

## Diseño

- Paleta club en `app/globals.css` (`:root` claro, `html.dark` oscuro) + `clubPaletteLight` / `clubPaletteDark` en `lib/constants.ts` (`clubPalette` = oscuro, alias).  
- No usar `#000000`, `#FFFFFF` o `#FF0000` puros; usar tokens existentes.  
- Tema por defecto **sistema** (`next-themes` en `ThemeProvider`); toggle `ThemeToggle` en login y `AppShell`.

## Arquitectura / componentes

- Páginas en `app/**/page.tsx`: composición y datos; **poca** UI inline.  
- Componentes reutilizables en `components/` (`layout`, `dashboard`, `payments`, `clothing`, `shared`, `ui`).  
- Si algo se repite en **2+** sitios → extraer componente.

## Secretos y datos

- Variables en **`.env.local`** (no git). Plantilla: `.env.example`.  
- Nunca `SERVICE_ROLE` ni claves en cliente ni `NEXT_PUBLIC_*` inadecuados.  
- **Mocks:** datos ficticios; **no** datos reales de menores o familias.

## Rutas útiles

- `/` redirige a `/login` (o home por rol si hay sesión); ya no hay landing de marketing  
- `/login` (sin registro público en la app; cuentas las gestiona el club)  
- `/api/auth/callback` — OAuth Google (PKCE; misma ruta que Team Manager)  
- `/parents`, `/admin`  
- `/admin/jugadores` y `/admin/entrenadores` — menú «Plantilla»; la tabla `coaches` solo admite service role (admin/manager). El rol `coach` aún no se asigna: hoy entraría en `/admin`.  
- **Personas:** `personas` es el perfil; `players` (una ficha por temporada), `coaches` y `users` apuntan con `person_id`. Los datos comunes se copian entre persona y fichas con disparadores. `payments` y `clothing_stock_movements` guardan `person_id` **además de** `player_id`/`coach_id` (no quitarlos: dan temporada y equipo).

## Convenciones

- Imports con alias `@/`.  
- `proxy.ts` raíz refresca sesión Supabase (`lib/supabase/proxy.ts`, runtime Node).  
- Cliente browser: `lib/supabase/client.ts`. Servidor: `lib/supabase/server.ts`. Operaciones privilegiadas: `lib/supabase/service-role.ts` (solo servidor).

---

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
