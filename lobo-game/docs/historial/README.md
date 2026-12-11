# Historial del desarrollo

Documentos y archivos que ya no describen el estado actual del juego, pero que se conservan como registro de cómo evolucionó el proyecto. **No los uses como referencia para correr o desplegar la app**: la documentación vigente está en [`docs/`](..) y en el [README principal](../../../README.md).

| Archivo | Qué es | Por qué está archivado |
|---|---|---|
| `PHASE_1_GAMEPLAY.md`, `PHASE_2_FIREBASE_NOTES.md` | Notas de las fases 1 y 2 del endurecimiento | Las reemplazan `ARCHITECTURE.md` y `SECURITY_LIMITATIONS.md` |
| `IMPLEMENTATION_SUMMARY.md`, `joining-process.md` | Primera integración con Realtime Database (cuando las salas vivían en `localStorage`) | Describen el esquema v1, ya retirado |
| `FIREBASE_REALTIME_DATABASE_SETUP.md` | Guía inicial de configuración | Sugiere el *test mode* de Firebase; la guía vigente es `FIREBASE_SETUP.md` |
| `app-workflow/` | Primera documentación de arquitectura | Habla de React 18 y de roles públicos en `rooms/` (esquema v1) |
| `MANUAL_TEST_PLAN.md` | Plan de pruebas manuales original | Lo reemplaza `PLAYTHROUGH_CHECKLIST.md`, con las reglas actuales |
| `LOBO_GAME_RULES.md` | Guía general del juego de mesa | Las reglas implementadas están en `GAME_RULES.md` |
| `LEGACY_ROOM_INVENTORY_2026-07-13.md` | Inventario de salas v1 (sin datos personales) | Lo cita `LEGACY_ROOM_POLICY.md` |
| `LANDING_REFERENCE.png` | Referencia visual de otro proyecto usada para diseñar la portada | Solo referencia de diseño |
| `rules/` | Reglas de Realtime Database anteriores a las fases 2 y 3 | Respaldo para un *rollback* de emergencia; permiten acceso público a salas, no desplegar |
