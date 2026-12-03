// Cliente de la API real (backend Spring Boot en backend/). Rutas de DOC-05 y, marcadas como
// propuesta, las que el contrato no tiene (rol de sesión, borrador de revisión, panel de admin).
import type { InicioSesionRequest, Sesion } from '../../acceso/tipos';
import type { ResultadoResponse } from '../../resultados/tipos';
import type {
  EvaluacionResponse,
  InstruccionesResponse,
  PalabraRegistrada,
  PreguntasSubpruebaResponse,
  SubpruebaActivaResponse,
  TestDetalle,
} from '../api/tipos';
import type { DecisionPalabra } from '../revision/tipos';

/** `VITE_API=real` conecta la propuesta al backend; sin ella usa los datos de ejemplo. */
export const usaApi = import.meta.env.VITE_API === 'real';

const CLAVE_TOKEN = 'bfa-propuesta-token';

export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export async function http<T>(ruta: string, metodo = 'GET', cuerpo?: unknown): Promise<T> {
  const token = sessionStorage.getItem(CLAVE_TOKEN);
  const r = await fetch(`/api/v1${ruta}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const datos = r.status === 204 ? undefined : await r.json().catch(() => undefined);
  if (!r.ok)
    throw new ErrorApi(
      r.status,
      datos?.codigo ?? 'ERROR',
      datos?.mensaje ?? 'No se pudo completar la acción. Intenta de nuevo.',
    );
  return datos as T;
}

/* ---------- Acceso (E14, E15 y rol de sesión) ---------- */

/** E14. Si la cuenta tiene varios roles (la cuenta `user`), entra como Sujeto. */
export async function iniciarSesion(s: InicioSesionRequest): Promise<Sesion> {
  const abrir = (rol?: string) =>
    http<Omit<Sesion, 'correo'>>('/auth/sesion', 'POST', { ...s, ...(rol ? { rol } : {}) });
  let sesion: Omit<Sesion, 'correo'>;
  try {
    sesion = await abrir();
  } catch (e) {
    if (!(e instanceof ErrorApi) || e.status !== 403) throw e;
    sesion = await abrir('SUJETO');
  }
  sessionStorage.setItem(CLAVE_TOKEN, sesion.token);
  return { ...sesion, correo: s.correo };
}

export async function cerrarSesion() {
  await http('/auth/sesion', 'DELETE').catch(() => undefined);
  sessionStorage.removeItem(CLAVE_TOKEN);
}

/** Propuesta: cambia el rol activo (Sujeto o Psicólogo para la cuenta `user`). */
export const cambiarRol = (rol: string) =>
  http<{ rolActivo: string; roles: string[] }>('/auth/sesion/rol', 'PUT', { rol });

/* ---------- Batería (E2–E8, E22, E24) ---------- */

const sub = (id: number, codigo: string) =>
  `/evaluaciones/${id}/subpruebas/${encodeURIComponent(codigo)}`;

export const api = {
  test: (id: number) => http<TestDetalle>(`/tests/${id}`),
  enCurso: () => http<EvaluacionResponse[]>('/evaluaciones?estado=EN_CURSO'),
  evaluacion: (id: number) => http<EvaluacionResponse>(`/evaluaciones/${id}`),
  instrucciones: (id: number, c: string) =>
    http<InstruccionesResponse>(`${sub(id, c)}/instrucciones`),
  iniciar: (id: number, c: string) =>
    http<SubpruebaActivaResponse>(`${sub(id, c)}/iniciar`, 'POST'),
  preguntas: (id: number, c: string) => http<PreguntasSubpruebaResponse>(`${sub(id, c)}/preguntas`),
  responder: (id: number, c: string, preguntaId: number, opcion: string) =>
    http(`${sub(id, c)}/respuestas`, 'PUT', { respuestas: [{ preguntaId, opcion }] }),
  palabras: (id: number, c: string, palabras: PalabraRegistrada[]) =>
    http(`${sub(id, c)}/respuestas`, 'PUT', { palabras }),
  /** Solo demo: cierra la subprueba en el servidor (perfil propuesta). */
  cerrarDemo: (id: number, c: string) => http(`${sub(id, c)}/cerrar-demo`, 'POST'),
  finalizar: (id: number) => http<EvaluacionResponse>(`/evaluaciones/${id}/finalizar`, 'POST'),

  /* ---------- Resultados y revisión (E9–E12) ---------- */
  resultado: (id: number) => http<ResultadoResponse>(`/evaluaciones/${id}/resultados`),
  calificaciones: () =>
    http<
      {
        evaluacionId: number;
        sujeto: string;
        estadoResultado: string | null;
        revision: number | null;
        palabrasPendientes: number;
      }[]
    >('/calificaciones'),
  borrador: (id: number) =>
    http<{
      calificacionId: number | null;
      revision: number | null;
      estadoRevision: string | null;
      revisionVigente: number | null;
      estadoResultado: string;
      palabras: {
        respuestaId: number;
        ordenEntrada: number;
        texto: string;
        decision: DecisionPalabra;
        motivo: string | null;
      }[];
    }>(`/evaluaciones/${id}/calificaciones/actual`),
  revisarPalabra: (
    id: number,
    calificacion: number,
    respuesta: number,
    decision: DecisionPalabra,
  ) =>
    http(
      `/evaluaciones/${id}/calificaciones/${calificacion}/palabras/${respuesta}/revision`,
      'PUT',
      {
        decision,
        motivo: null,
      },
    ),
  recalcular: (id: number, motivo: string) =>
    http<{ calificacionId: number; revision: number; estadoCalculo: string }>(
      `/evaluaciones/${id}/recalculos`,
      'POST',
      { motivo },
    ),
  publicar: (id: number, calificacionId: number, esperada: number | null) =>
    http(`/evaluaciones/${id}/resultados/vigente`, 'PUT', {
      calificacionId,
      motivo: 'Revisión de Fluidez Verbal',
      revisionVigenteEsperada: esperada,
      audiencia: ['PSICOLOGO', 'COORDINADOR'],
    }),
};
