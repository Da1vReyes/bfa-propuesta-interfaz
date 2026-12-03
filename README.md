# BFA · Sistema de evaluación (frontend, backend y base de datos)

Módulo de la **Batería Factorial de Aptitudes (BFA)** del Sistema Integrado de Evaluaciones. Proyecto de asignatura de Servicios Web, Ingeniería en Sistemas de Información (UAM).

- **Frontend:** React + TypeScript + Vite (`src/`).
- **Backend:** Spring Boot 3.5 + Java 17 (`backend/`), con la API del contrato DOC-05.
- **Base de datos:** PostgreSQL 17 con migraciones Flyway (`database/`).

El frontend funciona de dos formas: **conectado al backend** (datos reales en PostgreSQL) o **solo, con datos de ejemplo** (sin instalar nada más).

![Pregunta de Vocabulario](docs/capturas/06-pregunta-vocabulario.png)

## Entregables

| Entregable                                                                   | Archivo                                                                  |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Propuesta de interfaz (PDF; se importa en Figma con una página por pantalla) | [`docs/propuesta-interfaz.pdf`](docs/propuesta-interfaz.pdf)             |
| Propuesta de base de datos (PDF con diagramas ER y diccionario de datos)     | [`docs/propuesta-base-de-datos.pdf`](docs/propuesta-base-de-datos.pdf)   |
| Script SQL completo (PostgreSQL 17)                                          | [`database/bfa_esquema_completo.sql`](database/bfa_esquema_completo.sql) |
| Código: frontend y backend                                                   | [`src/`](src/) · [`backend/`](backend/)                                  |

## Correr todo (frontend + backend + base de datos)

Requiere Docker, Java 17 o superior y Node.js 22 o superior. Son tres terminales:

**1. Base de datos**

```bash
docker compose up -d db
```

**2. Backend** (crea las tablas y carga los datos de demo la primera vez)

```bash
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=propuesta
```

En Windows: `mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=propuesta`. Queda en `http://localhost:8080` y la documentación de la API en `http://localhost:8080/swagger-ui.html`.

**3. Frontend conectado al backend**

```bash
npm install
npm run dev:api
```

Abre `http://localhost:5173`.

## Cómo acceder

| Usuario | Contraseña | Qué hace                                                                                                                               |
| ------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `user`  | `user`     | **Responder la batería** (rol Sujeto) o **Revisar y ver resultados** (rol Psicólogo). La misma cuenta tiene los dos roles.             |
| `admin` | `admin`    | **Administración** (rol Coordinador): resumen, tests con versiones, preguntas y su respuesta correcta, alumnos y asignar evaluaciones. |

Los alumnos de ejemplo también pueden entrar: usuario y contraseña son su carné (por ejemplo `2026-1002` / `2026-1002`).

**Recorrido sugerido**

1. Entra con `user` → **Responder la batería** → responde o usa **Saltar sección** (arriba a la derecha) hasta el final.
2. Sal y vuelve a entrar con `user` → **Revisar y ver resultados** → decide las palabras de Fluidez Verbal → **Recalcular y publicar** → perfil con percentiles.
3. Entra con `admin` → **Alumnos** → elige a alguien → **Asignar evaluación**, o ve los resultados de Ana.

Para volver a responder con `user`, el administrador le asigna una evaluación nueva a «Usuario Demo».

**Empezar de cero:** `docker compose down -v` borra la base de datos; al volver a arrancar el backend se cargan otra vez los datos de demo.

## Correr solo el frontend (sin backend)

```bash
npm install
npm run dev
```

Usa datos de ejemplo en el navegador, con las mismas cuentas `user` y `admin`.

## Qué incluye

**Persona evaluada.** Portada con orden y tiempos (E2) → por cada subprueba: instrucciones y práctica (E24), preguntas una a una con el reloj del servidor (E5–E7), espera del cierre oficial y paso a la siguiente → cierre (E8). Cada familia se dibuja como pide la batería: palabras, figuras 3D, series con hueco, frases, operaciones y Fluidez Verbal.

**Profesional.** Al terminar, el backend califica con la clave aprobada: aciertos por subprueba, factores, totales y compuestos, y percentil por un rango exacto del baremo. Fluidez Verbal anula sola las palabras repetidas o con otra letra; el resto lo decide el psicólogo (E10). Luego recalcula (E11), publica (E12) y el perfil queda disponible (E9).

**Administración.** Resumen de estado; CRUD de tests con versiones (borrador, publicada, retirada) y una lista de lo que falta antes de publicar; preguntas con su respuesta correcta, reordenar, instrucciones y vista previa tal como la ve la persona; alumnos con búsqueda, filtro, acceso, avance por subprueba, resultados y asignación de evaluaciones (E3).

|                                                 |                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| ![Inicio de sesión](docs/capturas/01-login.png) | ![Resumen del administrador](docs/capturas/18-admin-resumen.png) |
| ![Fluidez Verbal](docs/capturas/11-fluidez.png) | ![Alumnos](docs/capturas/23-admin-alumnos.png)                   |

## Backend

Es el backend del equipo ([Nell16/sistema-evaluaciones](https://github.com/Nell16/sistema-evaluaciones)) con lo que faltaba para BFA. Lo nuevo está en paquetes `propuesta` dentro de cada capa (`controller`, `application`, `dto`, `exception`, `config/demo`):

| Endpoint                                                              | Qué hace                                                                     | Origen    |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------- |
| `PUT …/calificaciones/{id}/palabras/{respuestaId}/revision`           | E10: decisión sobre una palabra de Fluidez Verbal                            | DOC-05    |
| `POST /evaluaciones/{id}/recalculos`                                  | E11: nueva revisión del cálculo                                              | DOC-05    |
| `PUT /evaluaciones/{id}/resultados/vigente`                           | E12: publicar la revisión validada                                           | DOC-05    |
| `GET /calificaciones`, `GET /evaluaciones/{id}/calificaciones/actual` | Lista del psicólogo y borrador de revisión                                   | Propuesta |
| `PUT /auth/sesion/rol`                                                | Cambiar el rol activo de una cuenta con varios roles                         | Propuesta |
| `/admin/**`                                                           | Panel: tests, versiones (publicar con E31), preguntas, clave y alumnos       | Propuesta |
| `POST …/subpruebas/{codigo}/cerrar-demo`                              | Solo perfil `propuesta`: «Saltar sección» cierra la subprueba en el servidor | Demo      |

Además: E14 acepta un `rol` opcional y usuarios sin forma de correo (`user`, `admin`), y E8 dispara el primer cálculo cuando el cierre ya se confirmó. Las pruebas del equipo siguen pasando (`./mvnw test` con la base de datos de `compose.yaml`).

## Base de datos

32 tablas en PostgreSQL 17 con migraciones Flyway:

- `database/migraciones-del-proyecto/`: las 12 migraciones del repositorio del equipo (catálogo versionado, cuentas, sujetos y periodos, motor de evaluación, resultados y claves BFA).
- `database/propuesta/`: las 11 tablas nuevas. Son las de aplicación BFA, baremos y calificación que el modelo del equipo documenta pero aún no migra, `asignacion_baremo_bfa` (E9 ya la consulta) y `revision_palabra_fv`, que el endpoint E10 necesita.
- `database/bfa_esquema_completo.sql`: todo en orden, para ejecutarlo de una vez.

Los datos de demo no van en migraciones: los carga el backend con el perfil `propuesta` (`config/demo/DatosPropuestaBfaRunner.java`).

## Estructura

```text
src/features/bfa/propuesta/   Pantallas, cliente de la API y panel de administración
src/features/bfa/             Piezas del prototipo del equipo que la propuesta reutiliza
backend/                      API Spring Boot (equipo + propuesta)
database/                     Migraciones y propuesta SQL
docs/                         PDFs y capturas
```

## Créditos

- Frontend sobre el prototipo del equipo ([FLADavidentor/sistema-evaluaciones](https://github.com/FLADavidentor/sistema-evaluaciones)); backend y modelo de datos de [Nell16/sistema-evaluaciones](https://github.com/Nell16/sistema-evaluaciones).
- Las figuras 3D de Espacial son material de ejemplo de Ganis y Kievit (2015), con licencia CC BY 4.0. No son reactivos del BFA.
- Palabras, series, operaciones, alumnos, puntajes y el baremo son ficticios.
