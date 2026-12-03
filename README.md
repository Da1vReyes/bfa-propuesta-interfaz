# BFA · Propuesta de interfaz y de base de datos

Propuesta para el módulo de la **Batería Factorial de Aptitudes (BFA)** del Sistema Integrado de Evaluaciones. Proyecto de asignatura de Servicios Web, Ingeniería en Sistemas de Información (UAM).

Funciona de punta a punta con **datos de ejemplo y sin backend**. Cada pantalla recibe los mismos DTO que define el contrato de la API (DOC-05), así que conectarla es pasarle la respuesta del servidor.

![Pregunta de Vocabulario](docs/capturas/06-pregunta-vocabulario.png)

## Entregables

| Entregable                                                                   | Archivo                                                                  |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Propuesta de interfaz (PDF; se importa en Figma con una página por pantalla) | [`docs/propuesta-interfaz.pdf`](docs/propuesta-interfaz.pdf)             |
| Propuesta de base de datos (PDF con diagramas ER y diccionario de datos)     | [`docs/propuesta-base-de-datos.pdf`](docs/propuesta-base-de-datos.pdf)   |
| Script SQL completo (PostgreSQL 17)                                          | [`database/bfa_esquema_completo.sql`](database/bfa_esquema_completo.sql) |
| Código de la interfaz (React + TypeScript + Vite)                            | [`src/`](src/)                                                           |

## Correrlo

Requiere Node.js 22 o superior.

```bash
npm install
npm run dev
```

Abre `http://localhost:5173` y entra con una de estas cuentas de demo:

| Usuario | Contraseña | Qué ve                                                                     |
| ------- | ---------- | -------------------------------------------------------------------------- |
| `user`  | `user`     | Responder la batería paso a paso, o revisar Fluidez Verbal y ver el perfil |
| `admin` | `admin`    | Panel de administración: resumen, tests, preguntas y alumnos               |

Durante la batería, **Saltar sección** (arriba a la derecha) pasa a la siguiente subprueba para recorrerla rápido.

Otros comandos: `npm test` (pruebas), `npm run typecheck`, `npm run lint` y `npm run build`.

## Qué incluye

**Persona evaluada.** Portada con orden y tiempos (E2) → por cada subprueba: instrucciones y práctica (E24), preguntas una a una con reloj (E5–E7), espera del cierre oficial y paso a la siguiente → cierre (E8). Cada familia se dibuja como pide la batería: palabras, figuras 3D, series con hueco, frases, operaciones y Fluidez Verbal.

**Profesional.** Perfil por área con percentiles (E9), revisión de las palabras de Fluidez Verbal (E10), y recálculo y publicación (E11, E12).

**Administración.** Resumen de estado; CRUD de tests con versiones (borrador, publicada, retirada) y una lista de lo que falta antes de publicar; preguntas con su respuesta correcta, reordenar, instrucciones y vista previa tal como la ve la persona; alumnos con búsqueda, filtro, acceso y avance por subprueba. Borrar se puede deshacer.

|                                                 |                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| ![Inicio de sesión](docs/capturas/01-login.png) | ![Resumen del administrador](docs/capturas/18-admin-resumen.png) |
| ![Fluidez Verbal](docs/capturas/11-fluidez.png) | ![Alumnos](docs/capturas/23-admin-alumnos.png)                   |

## Base de datos

31 tablas en PostgreSQL 17 con migraciones Flyway:

- `database/migraciones-del-proyecto/`: las 12 migraciones del repositorio del equipo (catálogo versionado, cuentas, sujetos y periodos, motor de evaluación, resultados y claves BFA).
- `database/propuesta/`: las 10 tablas nuevas. Son las de aplicación BFA, baremos y calificación que el modelo del equipo documenta pero aún no migra, más `revision_palabra_fv`, que el endpoint E10 necesita y el modelo todavía no tiene.
- `database/bfa_esquema_completo.sql`: todo en orden, para ejecutarlo de una vez.

El esquema completo se verificó en PostgreSQL: todas las migraciones se ejecutan sin errores.

## Estructura

```text
src/features/bfa/propuesta/   Pantallas, datos de ejemplo y panel de administración
src/features/bfa/             Piezas del prototipo del equipo que la propuesta reutiliza
src/features/*/tipos.ts       Tipos del contrato de la API (DOC-05)
database/                     Migraciones y propuesta SQL
docs/                         PDFs y capturas
```

## Créditos

- La propuesta se construye sobre el prototipo del equipo ([FLADavidentor/sistema-evaluaciones](https://github.com/FLADavidentor/sistema-evaluaciones)) y el modelo de datos de [Nell16/sistema-evaluaciones](https://github.com/Nell16/sistema-evaluaciones). Los tipos, el dibujo por familia (`familias.ts`, razonamiento, verbal) y el catálogo del perfil vienen de ahí sin cambios.
- Las figuras 3D de Espacial son material de ejemplo de Ganis y Kievit (2015), con licencia CC BY 4.0. No son reactivos del BFA.
- Palabras, series, operaciones, alumnos y puntajes son ficticios.
