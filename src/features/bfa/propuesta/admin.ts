// Estado de EJEMPLO del panel de administración. Usa los tipos de administración (E25–E31) y de
// gestión (E18–E23); todo vive en el navegador. Crear o borrar un test completo no está en
// DOC-05 (solo versiones de un test existente): aquí se muestra como propuesta.
import { useEffect, useState } from 'react';
import type { EstadoVersion, OpcionRespuesta, PreguntaResponse } from '../../administracion/tipos';
import type { EstadoEvaluacion, SujetoResponse } from '../../evaluacion/tipos';
import type { ResultadoResponse } from '../../resultados/tipos';
import { PREGUNTAS_EJEMPLO, SUBPRUEBAS_DEMO, TEST_EJEMPLO, instruccionesDe } from './datosEjemplo';

export interface PreguntaAdmin extends PreguntaResponse {
  opciones: OpcionRespuesta[];
  /** Letra correcta (E30). Nunca llega a la persona evaluada. */
  clave: string | null;
}

export interface SubpruebaAdmin {
  /** Id de la configuración en el backend (modo API). */
  idConfiguracion?: number;
  codigo: string;
  nombre: string;
  tiempoLimiteSegundos: number | null;
  /** Cuántas alternativas lleva cada pregunta; nulo en respuesta libre (FV). */
  opciones: number | null;
  /** Texto que se muestra antes de empezar (E26 `instrucciones`). */
  instrucciones: string;
  preguntas: PreguntaAdmin[];
}

export interface TestAdmin {
  id: number;
  codigo: string;
  nombre: string;
  version: { id: number; numero: number; estado: EstadoVersion };
  subpruebas: SubpruebaAdmin[];
}

export interface AlumnoAdmin extends SujetoResponse {
  periodo: string;
  /** Puede iniciar la batería. */
  habilitado: boolean;
  evaluacion: { id?: number; estado: EstadoEvaluacion; cerradas: number; total?: number } | null;
}

export interface EstadoAdmin {
  tests: TestAdmin[];
  alumnos: AlumnoAdmin[];
  /** Subpruebas que aplica la batería, para el avance de cada alumno (modo API). */
  subpruebasBfa?: { codigo: string; nombre: string }[];
}

type Accion = void | Promise<void>;

/** Lo que el panel necesita. Lo cumplen los datos de ejemplo ({@link useAdmin}) y la API. */
export interface Admin {
  estado: EstadoAdmin;
  puedeDeshacer: boolean;
  deshacer: () => void;
  olvidarDeshacer: () => void;
  /** Último error de la API, para mostrarlo en el aviso. */
  error?: string | null;
  crearTest: (codigo: string, nombre: string) => number | Promise<number>;
  renombrarTest: (id: number, datos: { codigo?: string; nombre?: string }) => Accion;
  eliminarTest: (id: number) => Accion;
  cambiarVersion: (id: number, accion: 'publicar' | 'retirar' | 'nueva') => Accion;
  cambiarSubprueba: (
    id: number,
    codigo: string,
    datos: Partial<Pick<SubpruebaAdmin, 'tiempoLimiteSegundos' | 'instrucciones'>>,
  ) => Accion;
  guardarPregunta: (
    id: number,
    codigo: string,
    p: Omit<PreguntaAdmin, 'id'> & { id?: number },
  ) => Accion;
  moverPregunta: (id: number, codigo: string, preguntaId: number, delta: -1 | 1) => Accion;
  eliminarPregunta: (id: number, codigo: string, preguntaId: number) => Accion;
  agregarAlumno: (
    datos: Pick<AlumnoAdmin, 'identificadorInstitucional' | 'nombres' | 'apellidos'>,
  ) => Accion;
  alternarAcceso: (id: number) => Accion;
  reiniciarEvaluacion: (id: number) => Accion;
  eliminarAlumno: (id: number) => Accion;
  /** E9 del alumno (modo API); sin él se muestra el perfil de ejemplo. */
  resultadoDe?: (idEvaluacion: number) => Promise<ResultadoResponse>;
}

/* ---------- Datos de ejemplo ---------- */

/** Respuesta correcta de las preguntas de ejemplo del flujo (material ficticio). */
const CLAVES: Record<string, string[]> = {
  VOC1: ['A', 'B'],
  S1: ['B', 'C'],
  R1: ['C', 'C'],
  R2: ['B', 'B'],
  CV: ['A', 'B'],
  'N1-A': ['A', 'B'],
  'N2-A': ['B', 'B'],
};

const letras = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));

/** Preguntas de relleno para las subpruebas que el flujo de la demo no aplica. */
const relleno = (codigo: string, opciones: number, base: number): PreguntaAdmin[] =>
  [1, 2].map((n) => ({
    id: base + n,
    numeroVisible: n,
    ordenPresentacion: n,
    enunciado: `Pregunta de ejemplo ${n} de ${codigo}`,
    recursoRef: null,
    opciones: letras(opciones).map((letra) => ({ letra, texto: `Alternativa ${letra}` })),
    clave: 'A',
  }));

const BFA: TestAdmin = {
  id: TEST_EJEMPLO.id,
  codigo: TEST_EJEMPLO.codigo,
  nombre: TEST_EJEMPLO.nombre,
  version: { id: 1, numero: 1, estado: 'PUBLICADA' },
  subpruebas: TEST_EJEMPLO.subpruebas.map((s) => {
    const ejemplo = PREGUNTAS_EJEMPLO[s.codigo]?.preguntas;
    return {
      codigo: s.codigo,
      nombre: s.nombre,
      tiempoLimiteSegundos: s.tiempoLimiteSegundos,
      opciones: s.opciones,
      instrucciones: instruccionesDe(s.codigo).instrucciones,
      preguntas:
        s.opciones === null
          ? []
          : ejemplo
            ? ejemplo.map((p, i) => ({
                id: s.orden * 100 + i + 1,
                numeroVisible: p.numero,
                ordenPresentacion: p.numero,
                enunciado: p.enunciado,
                recursoRef: p.recursoUrl ?? null,
                opciones: p.opciones.map(({ letra, texto, recursoUrl }) => ({
                  letra,
                  texto: recursoUrl ?? texto,
                })),
                clave: CLAVES[s.codigo]?.[i] ?? null,
              }))
            : relleno(s.codigo, s.opciones, s.orden * 100),
    };
  }),
};

const WEILL: TestAdmin = {
  id: 2,
  codigo: 'WEILL',
  nombre: 'Test de inteligencia de Weill',
  version: { id: 2, numero: 1, estado: 'BORRADOR' },
  subpruebas: [
    {
      codigo: 'W1',
      nombre: 'Weill',
      tiempoLimiteSegundos: 1200,
      opciones: 6,
      instrucciones: '',
      preguntas: [],
    },
  ],
};

const alumno = (
  id: number,
  nombres: string,
  evaluacion: AlumnoAdmin['evaluacion'],
  habilitado = true,
): AlumnoAdmin => ({
  id,
  identificadorInstitucional: `2026-${String(1000 + id)}`,
  nombres,
  apellidos: 'Ejemplo',
  periodo: '2026-1',
  habilitado,
  evaluacion,
});

/** Personas ficticias. */
const INICIAL: EstadoAdmin = {
  tests: [BFA, WEILL],
  alumnos: [
    alumno(1, 'Ana', { estado: 'FINALIZADA', cerradas: SUBPRUEBAS_DEMO.length }),
    alumno(2, 'Luis', { estado: 'EN_CURSO', cerradas: 3 }),
    alumno(3, 'María', { estado: 'EN_CURSO', cerradas: 6 }),
    alumno(4, 'Carlos', null),
    alumno(5, 'Sofía', null),
    alumno(6, 'Diego', null, false),
  ],
};

/* ---------- Reglas (las aplicaría el backend) ---------- */

/** Lo que falta para publicar una versión: cada subprueba con preguntas y su respuesta correcta. */
export function faltantes(test: TestAdmin): { codigo: string; texto: string }[] {
  return test.subpruebas.flatMap((s) => {
    if (s.opciones === null) return [];
    if (s.preguntas.length === 0)
      return [{ codigo: s.codigo, texto: `${s.nombre}: sin preguntas` }];
    const sinClave = s.preguntas.filter((p) => !p.clave).length;
    return sinClave
      ? [
          {
            codigo: s.codigo,
            texto: `${s.nombre}: ${sinClave} sin respuesta correcta`,
          },
        ]
      : [];
  });
}

export const totalSubpruebasDemo = SUBPRUEBAS_DEMO.length;

/* ---------- Estado ---------- */

const CLAVE = 'bfa-propuesta-admin-v2';

const renumerar = (ps: PreguntaAdmin[]) =>
  ps.map((x, i) => ({ ...x, numeroVisible: i + 1, ordenPresentacion: i + 1 }));

/** Estado del admin, guardado en sessionStorage para que sobreviva a recargar. */
export function useAdmin(): Admin {
  const [estado, setEstado] = useState<EstadoAdmin>(() => {
    try {
      return (JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as EstadoAdmin | null) ?? INICIAL;
    } catch {
      return INICIAL;
    }
  });
  /** Último estado antes de borrar algo, para «Deshacer». */
  const [anterior, setAnterior] = useState<EstadoAdmin | null>(null);
  useEffect(() => {
    sessionStorage.setItem(CLAVE, JSON.stringify(estado));
  }, [estado]);

  const borrando = (f: (e: EstadoAdmin) => EstadoAdmin) => {
    setAnterior(estado);
    setEstado(f);
  };

  const cambiarTest = (id: number, f: (t: TestAdmin) => TestAdmin) =>
    setEstado((e) => ({ ...e, tests: e.tests.map((t) => (t.id === id ? f(t) : t)) }));

  const cambiarSubprueba = (id: number, codigo: string, f: (s: SubpruebaAdmin) => SubpruebaAdmin) =>
    cambiarTest(id, (t) => ({
      ...t,
      subpruebas: t.subpruebas.map((s) => (s.codigo === codigo ? f(s) : s)),
    }));

  const cambiarAlumno = (id: number, f: (a: AlumnoAdmin) => AlumnoAdmin) =>
    setEstado((e) => ({ ...e, alumnos: e.alumnos.map((a) => (a.id === id ? f(a) : a)) }));

  const siguienteId = (ids: number[]) => Math.max(0, ...ids) + 1;

  return {
    estado,
    puedeDeshacer: anterior !== null,
    deshacer: () => {
      if (anterior) setEstado(anterior);
      setAnterior(null);
    },
    olvidarDeshacer: () => setAnterior(null),

    /* Tests */
    crearTest: (codigo: string, nombre: string): number => {
      const id = siguienteId(estado.tests.map((t) => t.id));
      setEstado((e) => ({
        ...e,
        tests: [
          ...e.tests,
          {
            id,
            codigo,
            nombre,
            version: { id: id * 100, numero: 1, estado: 'BORRADOR' },
            subpruebas: [
              {
                codigo: 'P1',
                nombre: 'Parte 1',
                tiempoLimiteSegundos: 600,
                opciones: 4,
                instrucciones: '',
                preguntas: [],
              },
            ],
          },
        ],
      }));
      return id;
    },
    renombrarTest: (id: number, datos: { codigo?: string; nombre?: string }) =>
      cambiarTest(id, (t) => ({ ...t, ...datos })),
    eliminarTest: (id: number) =>
      borrando((e) => ({ ...e, tests: e.tests.filter((t) => t.id !== id) })),
    /** E31 publicar; retirar; o abrir una versión nueva en borrador (E25). */
    cambiarVersion: (id: number, accion: 'publicar' | 'retirar' | 'nueva') =>
      cambiarTest(id, (t) => ({
        ...t,
        version:
          accion === 'nueva'
            ? { id: t.version.id + 1, numero: t.version.numero + 1, estado: 'BORRADOR' }
            : { ...t.version, estado: accion === 'publicar' ? 'PUBLICADA' : 'RETIRADA' },
      })),

    /* Subpruebas (E26) */
    cambiarSubprueba: (
      id: number,
      codigo: string,
      datos: Partial<Pick<SubpruebaAdmin, 'tiempoLimiteSegundos' | 'instrucciones'>>,
    ) => cambiarSubprueba(id, codigo, (s) => ({ ...s, ...datos })),

    /* Preguntas (E27, E28, E30) */
    guardarPregunta: (id: number, codigo: string, p: Omit<PreguntaAdmin, 'id'> & { id?: number }) =>
      cambiarSubprueba(id, codigo, (s) => {
        if (p.id !== undefined) {
          return {
            ...s,
            preguntas: s.preguntas.map((x) => (x.id === p.id ? { ...x, ...p, id: x.id } : x)),
          };
        }
        const nueva: PreguntaAdmin = { ...p, id: siguienteId(s.preguntas.map((x) => x.id)) };
        return { ...s, preguntas: renumerar([...s.preguntas, nueva]) };
      }),
    moverPregunta: (id: number, codigo: string, preguntaId: number, delta: -1 | 1) =>
      cambiarSubprueba(id, codigo, (s) => {
        const i = s.preguntas.findIndex((x) => x.id === preguntaId);
        const j = i + delta;
        if (i < 0 || j < 0 || j >= s.preguntas.length) return s;
        const ps = [...s.preguntas];
        [ps[i], ps[j]] = [ps[j], ps[i]];
        return { ...s, preguntas: renumerar(ps) };
      }),
    eliminarPregunta: (id: number, codigo: string, preguntaId: number) =>
      borrando((e) => ({
        ...e,
        tests: e.tests.map((t) =>
          t.id !== id
            ? t
            : {
                ...t,
                subpruebas: t.subpruebas.map((s) =>
                  s.codigo !== codigo
                    ? s
                    : {
                        ...s,
                        preguntas: renumerar(s.preguntas.filter((x) => x.id !== preguntaId)),
                      },
                ),
              },
        ),
      })),

    /* Alumnos (E18, E22) */
    agregarAlumno: (
      datos: Pick<AlumnoAdmin, 'identificadorInstitucional' | 'nombres' | 'apellidos'>,
    ) =>
      setEstado((e) => ({
        ...e,
        alumnos: [
          ...e.alumnos,
          {
            ...datos,
            id: siguienteId(e.alumnos.map((a) => a.id)),
            periodo: '2026-1',
            habilitado: true,
            evaluacion: null,
          },
        ],
      })),
    alternarAcceso: (id: number) => cambiarAlumno(id, (a) => ({ ...a, habilitado: !a.habilitado })),
    reiniciarEvaluacion: (id: number) =>
      borrando((e) => ({
        ...e,
        alumnos: e.alumnos.map((a) =>
          a.id !== id
            ? a
            : {
                ...a,
                evaluacion:
                  a.evaluacion?.estado === 'EN_CURSO'
                    ? null
                    : { estado: 'EN_CURSO' as const, cerradas: 0 },
              },
        ),
      })),
    eliminarAlumno: (id: number) =>
      borrando((e) => ({ ...e, alumnos: e.alumnos.filter((a) => a.id !== id) })),
  };
}
