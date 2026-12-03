---
target: pedido de ropa detalle + editor de entregas previstas
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:C:\\Users\\sicil\\Desktop\\Desarrollo\\CVOrotava-Portal\\app\\(dashboard)\\admin\\ropa\\pedidos\\[id]\\page.tsx"
target_fingerprint: "sha256:d4f822d288a458db3d701702ec81e16aee45e7bd204a73f3571a4c286ad6116d"
target_path: "C:\\Users\\sicil\\Desktop\\Desarrollo\\CVOrotava-Portal\\app\\(dashboard)\\admin\\ropa\\pedidos\\[id]\\page.tsx"
timestamp: 2026-11-12T02-12-16Z
slug: app-dashboard-admin-ropa-pedidos-id-page-tsx
---
DEGRADED: single-context (no sub-agents: not requested by the user). Visual review first, detector after.

Score 25/40 (all 10 heuristics applied). Detector: 0 findings on 6 UI files. Mobile not verified (window resize did not change the viewport).

Priority issues
- [P1] Vuelta serigrafia: two red primaries (Pendiente ubicar, Cerrar pedido) plus ghost Numerar dorsales, with a passive checklist repeating them. Make each checklist step the action, one primary on the first unmet step, Cerrar pedido only when all done. (layout)
- [P1] The AHORA band is a large red wash with a red CTA inside; red also means faltante/eliminar. Neutral surface with a red accent rule, red reserved for the single primary. (quieter)
- [P2] Repeated information: summary strip vs verification panel, two links to the same place, duplicate headings (Editar borrador / Datos del pedido). (distill)
- [P2] Planned-deliveries editor spans ~1500px, no bulk assignment, planned dorsal not shown when numbering. Cap width, group garment+dorsal, add paste/bulk. (layout)
- [P2] Contradictory copy: Recibido band says Revisar faltantes while checklist says Sin unidades por llegar; confirm sheet titled Generar inventario. (clarify)

Personas: Alex (15 players = 15 cards, no bulk/keyboard), Jordan (three competing actions), Sam (done state by icon/colour only; focus untested).
