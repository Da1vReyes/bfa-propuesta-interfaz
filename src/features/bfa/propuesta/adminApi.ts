import { useCallback, useEffect, useState } from 'react';
import type { ResultadoResponse } from '../../resultados/tipos';
import type { Admin, EstadoAdmin, PreguntaAdmin, TestAdmin } from './admin';
import { api, http } from './api';

// Panel de administración contra el backend (rutas /api/v1/admin de la propuesta y E3/E9 del
// contrato). Cumple la misma interfaz que los datos de ejemplo, así que las pantallas no cambian.
// Borrar no se puede deshacer en el servidor: el aviso no ofrece «Deshacer».

interface TestApi {
  id: number;
  codigo: string;
  nombre: string;
  version: TestAdmin['version'];
  subpruebas: {
    idConfiguracion: number;
    codigo: string;
    nombre: string;
    tiempoLimiteSegundos: number | null;
    opciones: number | null;
    instrucciones: string;
    preguntas: PreguntaAdmin[];
  }[];
}

interface AlumnoApi {
  id: number;
  identificadorInstitucional: string;
  nombres: string;
  apellidos: string;
  periodo: string;
  habilitado: boolean;
  evaluacion: {
    id: number;
    estado: 'EN_CURSO' | 'FINALIZADA';
    cerradas: number;
    total: number;
  } | null;
}

const VACIO: EstadoAdmin = { tests: [], alumnos: [] };

export function useAdminApi(): Admin {
  const [estado, setEstado] = useState<EstadoAdmin>(VACIO);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const [tests, alumnos] = await Promise.all([
      http<TestApi[]>('/admin/tests'),
      http<AlumnoApi[]>('/admin/alumnos'),
    ]);
    const bfa = tests.find((t) => t.codigo === 'BFA');
    setEstado({
      tests: tests.map((t) => ({ ...t, subpruebas: t.subpruebas.map((s) => ({ ...s })) })),
      alumnos,
      subpruebasBfa: bfa?.subpruebas.map((s) => ({ codigo: s.codigo, nombre: s.nombre })),
    });
  }, []);

  useEffect(() => {
    cargar().catch((e: Error) => setError(e.message));
  }, [cargar]);

  /** Ejecuta, recarga y muestra el error si lo hay. */
  const hacer = async (accion: () => Promise<unknown>) => {
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    }
    await cargar().catch(() => undefined);
  };

  const config = (idTest: number, codigo: string) =>
    estado.tests.find((t) => t.id === idTest)?.subpruebas.find((s) => s.codigo === codigo)
      ?.idConfiguracion;

  const cuerpoPregunta = (p: Omit<PreguntaAdmin, 'id'>) => ({
    enunciado: p.enunciado,
    opciones: p.opciones,
    clave: p.clave,
  });

  return {
    estado,
    error,
    puedeDeshacer: false,
    deshacer: () => undefined,
    olvidarDeshacer: () => setError(null),

    crearTest: async (codigo, nombre) => {
      setError(null);
      try {
        const { id } = await http<{ id: number }>('/admin/tests', 'POST', { codigo, nombre });
        await cargar();
        return id;
      } catch (e) {
        setError((e as Error).message);
        return -1;
      }
    },
    renombrarTest: (id, datos) => {
      setEstado((e) => ({
        ...e,
        tests: e.tests.map((t) => (t.id === id ? { ...t, ...datos } : t)),
      }));
      void http(`/admin/tests/${id}`, 'PUT', datos).catch((e: Error) => setError(e.message));
    },
    eliminarTest: (id) => hacer(() => http(`/admin/tests/${id}`, 'DELETE')),
    cambiarVersion: (id, accion) =>
      hacer(() => http(`/admin/tests/${id}/version`, 'POST', { accion })),
    cambiarSubprueba: (id, codigo, datos) => {
      setEstado((e) => ({
        ...e,
        tests: e.tests.map((t) =>
          t.id !== id
            ? t
            : {
                ...t,
                subpruebas: t.subpruebas.map((s) => (s.codigo === codigo ? { ...s, ...datos } : s)),
              },
        ),
      }));
      void http(`/admin/configuraciones/${config(id, codigo)}`, 'PUT', datos).catch((e: Error) =>
        setError(e.message),
      );
    },
    guardarPregunta: (id, codigo, p) =>
      hacer(() =>
        p.id === undefined
          ? http(
              `/admin/configuraciones/${config(id, codigo)}/preguntas`,
              'POST',
              cuerpoPregunta(p),
            )
          : http(`/admin/preguntas/${p.id}`, 'PUT', cuerpoPregunta(p)),
      ),
    moverPregunta: (id, codigo, preguntaId, delta) => {
      const sub = estado.tests
        .find((t) => t.id === id)
        ?.subpruebas.find((s) => s.codigo === codigo);
      if (!sub) return;
      const ids = sub.preguntas.map((p) => p.id);
      const i = ids.indexOf(preguntaId);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      return hacer(() =>
        http(`/admin/configuraciones/${sub.idConfiguracion}/orden`, 'PUT', { preguntas: ids }),
      );
    },
    eliminarPregunta: (_id, _codigo, preguntaId) =>
      hacer(() => http(`/admin/preguntas/${preguntaId}`, 'DELETE')),

    agregarAlumno: (datos) => hacer(() => http('/admin/alumnos', 'POST', datos)),
    alternarAcceso: (id) => {
      const alumno = estado.alumnos.find((a) => a.id === id);
      return hacer(() =>
        http(`/admin/alumnos/${id}/acceso`, 'PUT', { habilitado: !alumno?.habilitado }),
      );
    },
    /** E3: asigna una evaluación BFA nueva con la versión publicada y el periodo activo. */
    reiniciarEvaluacion: (id) =>
      hacer(async () => {
        const bfa = estado.tests.find((t) => t.codigo === 'BFA');
        if (!bfa) throw new Error('No hay un test BFA.');
        const [detalle, periodos] = await Promise.all([
          api.test(bfa.id),
          http<{ id: number; disponible: boolean }[]>('/periodos?disponible=true'),
        ]);
        const periodo = periodos.find((p) => p.disponible) ?? periodos[0];
        if (!periodo) throw new Error('No hay un periodo disponible.');
        await http('/evaluaciones', 'POST', {
          testId: bfa.id,
          versionFormularioId: detalle.versionFormularioId,
          sujetoId: id,
          periodoId: periodo.id,
          fluidez: { letraInicial: 'M' },
        });
      }),
    eliminarAlumno: (id) => hacer(() => http(`/admin/alumnos/${id}`, 'DELETE')),
    resultadoDe: (idEvaluacion) =>
      http<ResultadoResponse>(`/evaluaciones/${idEvaluacion}/resultados`),
  };
}
