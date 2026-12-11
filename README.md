# Lobo — Los Hombres Lobo de Castronegro · React · TypeScript · Firebase

[![CI](https://github.com/juan-barrios/Lobo-The-Game/actions/workflows/ci.yml/badge.svg)](https://github.com/juan-barrios/Lobo-The-Game/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9%20(strict)-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Realtime%20Database-FFCA28?logo=firebase&logoColor=black)
![Pruebas](https://img.shields.io/badge/pruebas-Vitest%20%2B%20emulador-6E9F18?logo=vitest&logoColor=white)

**Juego multijugador en tiempo real, en el navegador, del clásico «Hombres Lobo»: cada jugador usa su propio teléfono o computadora y el estado de la partida se sincroniza al instante entre todos.**

- **Frontend (React + TypeScript):** sala de espera con código e invitación por QR, configuración de roles y temporizadores, fases de noche y día, votaciones y pantalla final.
- **Backend sin servidor (Firebase):** autenticación anónima y Realtime Database con reglas de seguridad estrictas que separan la información pública de la secreta (roles, votos nocturnos, acciones de cada rol).

<p align="center">
  <img src="lobo-game/docs/img/partida-movil.png" alt="Cuatro pantallas de una partida en celular: revelación del rol de Hombre Lobo, acción nocturna de los lobos, votación de día y pantalla final con los equipos" width="860">
</p>

<table>
  <tr>
    <td align="center"><img src="lobo-game/docs/img/inicio.png" alt="Pantalla de inicio para crear o unirse a una sala" width="260"></td>
    <td align="center"><img src="lobo-game/docs/img/sala-de-espera.png" alt="Sala de espera del anfitrión con código QR para invitar y lista de 8 jugadores" width="260"></td>
    <td align="center"><img src="lobo-game/docs/img/moderador.png" alt="Vista del moderador durante la noche con el control de fases" width="260"></td>
  </tr>
  <tr>
    <td align="center"><sub>Inicio: crear o unirse a una sala</sub></td>
    <td align="center"><sub>Sala de espera con invitación por QR</sub></td>
    <td align="center"><sub>Vista del moderador durante la noche</sub></td>
  </tr>
</table>

<sub>Capturas de una partida real de 8 jugadores contra los emuladores de Firebase (`npm run dev:emulators`). La interfaz del juego está en inglés.</sub>

## Contenido

- [El reto técnico](#el-reto-técnico)
- [Características](#características)
- [Cómo funciona](#cómo-funciona)
- [Aspectos técnicos destacados](#aspectos-técnicos-destacados)
- [Reglas implementadas](#reglas-implementadas)
- [Instalación](#instalación)
- [Uso](#uso)
- [Pruebas y calidad](#pruebas-y-calidad)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Limitaciones y trabajo futuro](#limitaciones-y-trabajo-futuro)
- [Solución de problemas](#solución-de-problemas)
- [Documentación](#documentación)

---

## El reto técnico

En «Hombres Lobo» todo el juego depende de la **información oculta**: nadie debe saber quién es lobo, a quién eligió la vidente o qué pociones le quedan a la bruja. En la mesa eso lo resuelve un narrador; en una app multijugador lo tiene que resolver el sistema.

El reto fue construir un juego en tiempo real para grupos de 4 o más personas, cada una en su dispositivo, sin un servidor propio, en el que:

1. **Lo secreto nunca llegue al navegador equivocado.** Los roles y las acciones nocturnas viven en rutas privadas de la base de datos y las reglas de Firebase impiden leerlas a quien no corresponde.
2. **Varios navegadores escriban al mismo tiempo sin romper la partida.** Dos jugadores pueden votar, desconectarse o tomar el control de la sala en el mismo instante.
3. **La partida sobreviva a desconexiones.** Si alguien recarga la página o pierde la red, vuelve a su lugar; si el anfitrión se va, otro jugador toma el control.

---

## Características

- **Salas privadas** con código de 4 dígitos, enlace de invitación y **código QR**.
- **Sala de espera** con presencia en vivo, expulsión de jugadores, cambio de anfitrión y modo **moderador** (el anfitrión dirige sin jugar).
- **Ocho roles:** aldeano, lobo, vidente, Cupido y enamorados, bruja, cazador, niña y alguacil (elegido por votación, con voto doble).
- **Configuración por partida:** número de lobos, roles activos, asistencia de votación, narración, revelar el rol al morir y duración de cada fase.
- **Narrador con audio** (23 pistas) que se reproduce solo en el dispositivo del anfitrión.
- **Votaciones** de exilio y de alguacil con desempate: un primer empate repite la votación y un segundo exilia al azar entre los empatados.
- **Tres tipos de victoria automática** (aldea, lobos y enamorados) y **revancha** con la misma sala.
- **Reconexión:** el jugador recupera su lugar en el mismo navegador; el anfitrión tiene 30 s de gracia antes de que otro tome el control.

---

## Cómo funciona

### Arquitectura

```mermaid
flowchart LR
    subgraph NAV["Cada navegador · React"]
        UI["Páginas<br/>(Landing, Sala, Juego, Final)"] --> CTX["GameContext<br/>estado y comandos"]
        CTX --> RULES["Lógica pura del juego<br/>src/utils (sin Firebase)"]
        CTX --> OPS["Operaciones Firebase<br/>src/services"]
        AUTH["AuthContext<br/>login anónimo"] --> CTX
    end
    OPS <-->|"suscripciones en tiempo real<br/>+ transacciones"| RTDB
    subgraph FB["Firebase"]
        RTDB[("Realtime Database")]
        RR["Reglas de seguridad<br/>database.rules.json"] -. protegen .- RTDB
        FA["Authentication<br/>(anónima)"]
    end
    AUTH <--> FA
```

- La **lógica del juego** (reparto de roles, orden de la noche, votos, muertes y victoria) son funciones puras en `src/utils`, sin dependencias de Firebase, por lo que se prueban de forma aislada.
- `GameContext` conecta la interfaz con la base de datos: se suscribe a la sala y expone comandos como votar, usar una poción o pasar de fase.
- `src/services` concentra las **transacciones** de Firebase: reservar el código de sala, unirse, iniciar o reiniciar la partida, registrar acciones y tomar el control de una resolución.

### Datos públicos y privados

| Ruta | Contenido | Quién puede leer |
|---|---|---|
| `rooms/{código}` | Fase, ronda, configuración, jugadores **sin rol**, votos de día | Participantes autenticados de la sala |
| `roomPrivate/{código}/players/{id}` | Rol, enamorado, descubrimientos, pociones | El propio jugador y el anfitrión o moderador |
| `roomPrivate/{código}/actions/{partida}` | Acciones nocturnas de cada rol | Quien la hizo y el anfitrión o moderador |
| `roomPrivate/{código}/seerRequests` | Permiso de un solo uso para que la vidente vea un rol | La vidente que lo pidió y el anfitrión |
| `roomActions/{código}/{partida}` | Recibos de acción idempotentes | Su autor; validados contra fase y partida |

Los registros públicos de jugadores **nunca** contienen `role` ni `loverId`, y lo que ve la niña no se guarda en la base de datos.

### Flujo de una partida

```mermaid
stateDiagram-v2
    [*] --> waiting: anfitrión crea la sala
    waiting --> night: iniciar (mín. 4 jugadores)
    state night {
        [*] --> cupid: solo la 1.ª noche
        cupid --> seer
        [*] --> seer
        seer --> werewolves
        werewolves --> witch
        witch --> [*]
    }
    night --> day: amanece, se anuncian las muertes
    day --> voting: elección de alguacil o exilio
    voting --> voting: primer empate, se vota de nuevo
    voting --> night: exilio resuelto
    night --> finished: alguien gana
    voting --> finished: alguien gana
    finished --> waiting: revancha
    finished --> [*]
```

Las muertes pasan por una **resolución central** con identificadores estables: curación, veneno, exilio, disparo del cazador y muerte en cadena de los enamorados se procesan una sola vez. El cazador y la sucesión del alguacil pausan la resolución y los temporizadores hasta que el jugador decide (o hasta que el anfitrión lo omite tras 15 s).

### Seguridad en capas

1. **Autenticación:** cada navegador recibe una identidad anónima (UID de Firebase).
2. **Reglas de Realtime Database:** todo está denegado por defecto. Las reglas atan cada jugador a su UID, aíslan los registros privados, validan la fase y la partida de cada acción y bloquean las salas cerradas o vencidas.
3. **Transacciones y *leases*:** coordinan a varios navegadores que escriben a la vez y permiten que otro cliente retome una resolución abandonada después de 15 s.

---

## Aspectos técnicos destacados

- **Separación estricta de información oculta.** La versión 2 del esquema movió roles, votos nocturnos, la víctima de los lobos y el autor de cada decisión pendiente a rutas privadas. La auditoría de seguridad está documentada en [`KNOWN_ISSUES.md`](lobo-game/docs/KNOWN_ISSUES.md).
- **Permisos de un solo uso.** La vidente no puede leer roles libremente: pide un permiso para un jugador y una ronda, y la regla de lectura solo vale para esa petición.
- **Concurrencia sin servidor.** La reserva del código (hasta 20 intentos), el inicio, el reinicio, la unión a la sala y las transferencias de control usan transacciones. Cada acción lleva el ID de la partida y una versión de fase, así que las acciones viejas de un cliente atrasado se rechazan.
- **Idempotencia.** Las muertes y los comandos tienen IDs estables, y declarar al ganador está protegido contra duplicados aunque dos navegadores lo intenten a la vez.
- **Identidad en cuatro niveles:** UID de Firebase, jugador lógico, sesión del navegador y conexión. Esto permite reconectar sin que otra pestaña «robe» el lugar de un jugador.
- **Presencia en tiempo real** con `.info/connected`, `onDisconnect` y marcas de tiempo del servidor.
- **Reparto de roles justo** con Fisher–Yates y validación de la composición (siempre menos lobos que el resto de los jugadores y suficientes jugadores para los roles elegidos) tanto en la sala como al iniciar.
- **Rendimiento:** rutas con carga diferida (`React.lazy`) y *chunks* separados para React y Firebase; los audios se emiten como archivos aparte.
- **TypeScript estricto** en todo el proyecto y ESLint con las reglas de React Hooks.

---

## Reglas implementadas

| Rol | Qué hace |
|---|---|
| Aldeano | Discute y vota de día |
| Lobo | De noche, los lobos vivos eligen una víctima; ven los votos de los demás lobos y pueden cambiarlo |
| Vidente | Cada noche ve el rol de un jugador |
| Cupido | La primera noche une a dos enamorados; si uno muere, el otro también |
| Bruja | Una poción de vida y una de muerte para toda la partida |
| Cazador | Al morir, dispara a un jugador vivo |
| Niña | Durante el turno de los lobos ve a un lobo al azar por 4 s, con 25 % de riesgo de ser descubierta y morir al amanecer |
| Alguacil | Se elige por votación; su voto de exilio vale doble y al morir nombra sucesor |

**Victoria**, en este orden: los enamorados ganan si son los dos últimos vivos y de equipos distintos; la aldea gana si no queda ningún lobo; los lobos ganan si igualan o superan a los demás vivos.

El detalle completo está en [`GAME_RULES.md`](lobo-game/docs/GAME_RULES.md).

---

## Instalación

**Requisitos:**
- Node.js 20 o superior y npm.
- Un proyecto de Firebase con **Realtime Database** y **autenticación anónima** activadas.
- Solo para las pruebas de reglas: Java 17 o superior y Firebase CLI.

```
git clone https://github.com/juan-barrios/Lobo-The-Game.git
cd Lobo-The-Game/lobo-game
npm install
cp .env.local.example .env.local      # en PowerShell: Copy-Item .env.local.example .env.local
```

Llena `.env.local` con los valores de la app web registrada en Firebase (*Configuración del proyecto → Tus apps*):

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_DATABASE_URL=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Si falta alguna variable, la app se detiene al arrancar con un mensaje que dice cuál. `.env.local` está en `.gitignore` y nunca se sube al repositorio.

Después, despliega las reglas de seguridad incluidas en tu proyecto:

```
firebase use <tu-proyecto>
firebase deploy --only database
```

La guía completa está en [`FIREBASE_SETUP.md`](lobo-game/docs/FIREBASE_SETUP.md) y [`DEPLOYMENT.md`](lobo-game/docs/DEPLOYMENT.md).

---

## Uso

```
npm run dev              # servidor de desarrollo con tu proyecto de Firebase (.env.local)
npm run dev:emulators    # todo local: emuladores de Firebase + Vite, sin credenciales
```

`dev:emulators` usa el proyecto aislado `demo-lobo-the-game` y los emuladores de Auth y Realtime Database con las mismas reglas de seguridad, así que se puede probar una partida completa sin crear un proyecto de Firebase. Necesita Java 17 o superior y Firebase CLI.

1. Abre la URL que muestra Vite, escribe tu nombre y **crea una sala**.
2. Comparte el código, el enlace o el QR. Cada jugador entra desde su propio navegador (para probar solo, usa ventanas de incógnito o perfiles distintos).
3. En la sala de espera, el anfitrión elige el número de lobos, los roles y los tiempos, y pulsa **Iniciar** cuando haya al menos 4 jugadores.
4. Si el narrador está apagado, el anfitrión queda como **moderador** y no juega; hace falta un navegador más.

| Comando | Función |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run dev:emulators` | Servidor de desarrollo contra los emuladores locales de Firebase |
| `npm run typecheck` | Revisión estricta de TypeScript |
| `npm run lint` | ESLint, incluidas las reglas de React Hooks |
| `npm run test:unit` | Pruebas de lógica y de componentes con Firebase simulado |
| `npm run test:simulation` | Simulación de una partida completa |
| `npm run test:rules` | Pruebas de las reglas de seguridad contra el emulador de Firebase |
| `npm run build` | Revisión de tipos y compilación optimizada |
| `npm run preview` | Sirve la compilación localmente |

---

## Pruebas y calidad

```
npm run test:unit
npm run test:simulation
npm run test:rules
```

| Nivel | Qué se verifica |
|---|---|
| Reglas del juego | Desempates, voto doble del alguacil, orden de la noche, pociones de la bruja, cazador, enamorados, prioridad de las victorias |
| Roles | Reparto aleatorio sin sesgo, composición válida según el número de jugadores, vista de la niña |
| Concurrencia e identidad | Reserva atómica del código con creadores simultáneos, separación de UID, jugador y sesión, rechazo de acciones viejas, exclusividad de los *leases* y de las acciones por tiempo agotado |
| Privacidad del esquema | Que los votos nocturnos y el autor de cada decisión pendiente no se escriban en rutas públicas |
| Modos de anfitrión | Anfitrión que juega con narrador, moderador que no juega y limpieza del estado para la revancha |
| Componentes | Autenticación anónima y sala de espera renderizadas con Testing Library |
| Simulación | Una partida completa de inicio a fin (noche → día → votación → final) con Firebase simulado en memoria |
| Reglas de Firebase | 34 casos contra el **emulador** de Realtime Database y Auth: quién puede leer o escribir cada ruta, permisos de un solo uso, salas cerradas y vencidas, acciones de jugadores expulsados |

Resultado en esta versión: **102 pruebas pasan** (67 de lógica y componentes, 1 simulación completa y 34 de reglas en el emulador), y `typecheck`, `lint` y `build` terminan sin errores. GitHub Actions repite todas estas revisiones en cada *push* y *pull request* ([`ci.yml`](.github/workflows/ci.yml)).

Las pruebas de reglas usan el proyecto aislado `demo-lobo-the-game`, así que nunca tocan datos reales. Para lo que no cubren las pruebas automáticas (varios dispositivos reales a la vez) existe una lista de verificación manual: [`PLAYTHROUGH_CHECKLIST.md`](lobo-game/docs/PLAYTHROUGH_CHECKLIST.md).

---

## Estructura del proyecto

```
└── lobo-game/
    ├── src/
    │   ├── main.tsx, App.tsx       Punto de entrada y rutas (carga diferida)
    │   ├── firebase.ts             Inicialización de Firebase desde variables de entorno
    │   ├── context/                AuthContext (login anónimo) y GameContext (estado y comandos)
    │   ├── services/               Transacciones, identidad, sesión y presencia en Firebase
    │   ├── utils/                  Lógica pura: roles, reglas, votos, decisiones pendientes, narrador
    │   ├── pages/                  Landing, unirse, sala de espera, partida y final
    │   ├── components/             Componentes reutilizables (modal de confirmación)
    │   ├── hooks/                  useGame y temporizadores de fase
    │   ├── types/                  Tipos del dominio (sala, jugador, fases, votos)
    │   └── audio/                  Pistas del narrador
    ├── tests/
    │   ├── logic/                  Pruebas de reglas del juego y del esquema
    │   ├── components/             Pruebas de componentes React
    │   ├── rules/                  Pruebas de reglas contra el emulador
    │   └── full_simulation.test.ts Partida completa simulada
    ├── docs/                       Arquitectura, reglas, seguridad, despliegue y pruebas manuales
    │   └── historial/              Documentos de etapas anteriores (solo como registro)
    ├── database.rules.json         Reglas de seguridad de Realtime Database
    ├── firebase.json               Emuladores y reglas
    └── .env.local.example          Plantilla de configuración (sin credenciales)
```

---

## Limitaciones y trabajo futuro

- **El navegador del anfitrión es la autoridad.** No hay Cloud Functions: el anfitrión reparte los roles, resuelve la noche y declara al ganador. Las reglas limitan quién escribe y qué ve cada uno, pero un anfitrión con un cliente modificado podría alterar el resultado. Por eso el juego está pensado para **grupos de confianza**. El siguiente paso es mover el reparto de roles, la resolución de fases y la victoria a funciones en el servidor ([`SECURITY_LIMITATIONS.md`](lobo-game/docs/SECURITY_LIMITATIONS.md)).
- La identidad anónima se recupera en el mismo perfil del navegador, no al cambiar de dispositivo.
- Sin narrador, cada rol tiene un tiempo corto para actuar (Cupido, 10 s) y no se muestra una cuenta regresiva; si se acaba, la acción no se registra. Falta mostrar el tiempo restante en ese modo.
- Las salas vencen a las 24 h, pero no hay un proceso programado que las borre.
- No hay pruebas automáticas con varios navegadores reales; esa parte se cubre con la lista de verificación manual.
- `GameContext.tsx` y `GameRoom.tsx` son archivos grandes; dividirlos por responsabilidad facilitaría el mantenimiento.

---

## Solución de problemas

| Síntoma | Solución |
|---|---|
| «Missing required Firebase configuration: …» al arrancar | Falta `.env.local` o alguna variable; copia `.env.local.example` y llena los seis valores |
| `PERMISSION_DENIED` al crear o unirse a una sala | Activa la autenticación anónima y despliega `database.rules.json` en tu proyecto |
| `npm run test:rules` no arranca el emulador | Instala Java 17 o superior y Firebase CLI (`npm install -g firebase-tools`) |
| El narrador no suena | El navegador bloquea el audio automático hasta que el anfitrión toca la página; el juego sigue funcionando sin audio |
| Al recargar, el jugador entra como alguien nuevo | La sesión se recupera solo en el mismo navegador y perfil; en incógnito se pierde al cerrar la ventana |
| No se puede iniciar la partida | Se necesitan al menos 4 jugadores activos y un número de lobos válido para ese grupo |
| La sala ya no acepta acciones | La sala venció (24 h) o se cerró; crea una sala nueva |

---

## Documentación

| Documento | Contenido |
|---|---|
| [ARCHITECTURE.md](lobo-game/docs/ARCHITECTURE.md) | Capas, identidad y presencia, rutas de la base de datos y modelo de coordinación |
| [GAME_RULES.md](lobo-game/docs/GAME_RULES.md) | Reglas exactas, orden de la noche y prioridad de victorias |
| [SECURITY_LIMITATIONS.md](lobo-game/docs/SECURITY_LIMITATIONS.md) | Controles aplicados, límites y migración a un backend confiable |
| [KNOWN_ISSUES.md](lobo-game/docs/KNOWN_ISSUES.md) | Auditoría de errores por severidad (P0–P3) y su seguimiento |
| [FIREBASE_SETUP.md](lobo-game/docs/FIREBASE_SETUP.md) | Configuración de Firebase y de las reglas |
| [DEPLOYMENT.md](lobo-game/docs/DEPLOYMENT.md) | Pasos para desplegar |
| [PLAYTHROUGH_CHECKLIST.md](lobo-game/docs/PLAYTHROUGH_CHECKLIST.md) | Lista de verificación manual con varios dispositivos |
| [LEGACY_ROOM_POLICY.md](lobo-game/docs/LEGACY_ROOM_POLICY.md) | Política para las salas del esquema anterior |

La documentación técnica en `lobo-game/docs/` está en inglés.
