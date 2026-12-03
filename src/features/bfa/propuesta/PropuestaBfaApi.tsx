import { useEffect, useState, type ReactNode } from 'react';
import type { Sesion } from '../../acceso/tipos';
import type { ResultadoResponse } from '../../resultados/tipos';
import type {
  EvaluacionResponse,
  InstruccionesResponse,
  PreguntasSubpruebaResponse,
  SubpruebaConfig,
  TestDetalle,
} from '../api/tipos';
import type { BorradorRevision } from '../revision/tipos';
import { useAdminApi } from './adminApi';
import { api, cambiarRol, cerrarSesion, iniciarSesion } from './api';
import {
  Cierre,
  EsperaCierre,
  FluidezVerbal,
  Hoja,
  Inicio,
  Instrucciones,
  Login,
  Marca,
  Perfil,
  Portada,
  Revision,
  Subprueba,
  Transicion,
} from './pantallas';
import { PanelAdmin } from './pantallasAdmin';

// Propuesta conectada al backend: mismas pantallas, datos de la API. El servidor manda el orden,
// el reloj y el cierre; «Saltar sección» usa el cierre de demo del perfil propuesta.

type Paso =
  | { en: 'inicio' }
  | { en: 'cargando' }
  | { en: 'aviso'; titulo: string; texto: string }
  | { en: 'portada' }
  | { en: 'instrucciones'; codigo: string; datos: InstruccionesResponse }
  | { en: 'subprueba'; codigo: string; datos: PreguntasSubpruebaResponse; letra?: string }
  | { en: 'espera'; codigo: string }
  | { en: 'transicion'; codigo: string }
  | { en: 'cierre' }
  | { en: 'perfil'; evaluacionId: number; resultado: ResultadoResponse }
  | { en: 'revision'; evaluacionId: number; borrador: BorradorRevision; vigente: number | null }
  | { en: 'admin' };

const CLAVE = 'bfa-propuesta-api';

function leerSesion(): Sesion | null {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Sesion | null;
  } catch {
    return null;
  }
}

export function PropuestaBfaApi() {
  const [sesion, setSesion] = useState<Sesion | null>(leerSesion);
  const [paso, setPaso] = useState<Paso>(() =>
    leerSesion()?.rolActivo === 'COORDINADOR' ? { en: 'admin' } : { en: 'inicio' },
  );
  const [test, setTest] = useState<TestDetalle | null>(null);
  const [evaluacion, setEvaluacion] = useState<EvaluacionResponse | null>(null);

  useEffect(() => {
    if (sesion) sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
    else sessionStorage.removeItem(CLAVE);
  }, [sesion]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [paso.en]);

  // El BFA para las tarjetas de inicio y la portada (E2).
  useEffect(() => {
    if (!sesion || sesion.rolActivo === 'COORDINADOR' || test) return;
    api.test(1).then(setTest, () => undefined);
  }, [sesion, test]);

  const fallar = (e: unknown) =>
    setPaso({ en: 'aviso', titulo: 'Algo salió mal.', texto: (e as Error).message });

  const salir = () => {
    void cerrarSesion();
    setSesion(null);
    setEvaluacion(null);
    setPaso({ en: 'inicio' });
  };

  /* ---------- Persona evaluada ---------- */

  const responder = async () => {
    setPaso({ en: 'cargando' });
    try {
      await cambiarRol('SUJETO');
      const enCurso = await api.enCurso();
      if (enCurso.length === 0) {
        setPaso({
          en: 'aviso',
          titulo: 'No tienes una evaluación pendiente.',
          texto: 'Pide al coordinador que te asigne una (Administración › Alumnos).',
        });
        return;
      }
      const ev = await api.evaluacion(enCurso[0].id);
      setEvaluacion(ev);
      setTest(await api.test(ev.testId));
      setPaso({ en: 'portada' });
    } catch (e) {
      fallar(e);
    }
  };

  const siguiente = async (ev: EvaluacionResponse) => {
    const pendiente = ev.subpruebas.find((s) => s.estado !== 'CERRADA');
    if (!pendiente) {
      setPaso({ en: 'cargando' });
      await api.finalizar(ev.id);
      setPaso({ en: 'cierre' });
      return;
    }
    if (pendiente.estado === 'ACTIVA') return abrirSubprueba(ev.id, pendiente.codigo);
    setPaso({
      en: 'instrucciones',
      codigo: pendiente.codigo,
      datos: await api.instrucciones(ev.id, pendiente.codigo),
    });
  };

  const continuar = async () => {
    if (!evaluacion) return;
    try {
      const ev = await api.evaluacion(evaluacion.id);
      setEvaluacion(ev);
      await siguiente(ev);
    } catch (e) {
      fallar(e);
    }
  };

  const abrirSubprueba = async (id: number, codigo: string, letra?: string) => {
    const datos = await api.preguntas(id, codigo);
    setPaso({ en: 'subprueba', codigo, datos, letra: letra ?? datos.letraInicial ?? undefined });
  };

  const empezar = async (codigo: string) => {
    if (!evaluacion) return;
    try {
      const activa = await api.iniciar(evaluacion.id, codigo);
      await abrirSubprueba(evaluacion.id, codigo, activa.letraInicial);
    } catch (e) {
      fallar(e);
    }
  };

  /** Cierre de demo en el servidor y paso a lo que sigue. */
  const cerrarYSeguir = async (codigo: string) => {
    if (!evaluacion) return;
    try {
      await api.cerrarDemo(evaluacion.id, codigo).catch(() => undefined);
      const ev = await api.evaluacion(evaluacion.id);
      setEvaluacion(ev);
      if (ev.subpruebas.every((s) => s.estado === 'CERRADA')) await siguiente(ev);
      else setPaso({ en: 'transicion', codigo });
    } catch (e) {
      fallar(e);
    }
  };

  /* ---------- Profesional ---------- */

  const revisar = async () => {
    setPaso({ en: 'cargando' });
    try {
      await cambiarRol('PSICOLOGO');
      const lista = await api.calificaciones();
      const elegida = lista.find((c) => c.palabrasPendientes > 0) ?? lista[0];
      if (!elegida) {
        setPaso({
          en: 'aviso',
          titulo: 'No hay evaluaciones por revisar.',
          texto: 'Aparecerán aquí cuando una persona termine la batería.',
        });
        return;
      }
      await abrirResultado(elegida.evaluacionId);
    } catch (e) {
      fallar(e);
    }
  };

  const abrirResultado = async (evaluacionId: number) => {
    const borrador = await api.borrador(evaluacionId);
    if (borrador.estadoResultado === 'DISPONIBLE' && borrador.estadoRevision === 'VALIDADA') {
      setPaso({ en: 'perfil', evaluacionId, resultado: await api.resultado(evaluacionId) });
      return;
    }
    abrirRevision(evaluacionId, borrador);
  };

  const abrirRevision = (evaluacionId: number, b: Awaited<ReturnType<typeof api.borrador>>) =>
    setPaso({
      en: 'revision',
      evaluacionId,
      vigente: b.revisionVigente,
      borrador: {
        calificacionId: b.calificacionId,
        revision: b.revision,
        revisionVigente: b.revisionVigente,
        palabras: b.palabras,
      },
    });

  /* ---------- Pantallas ---------- */

  if (!sesion) {
    return (
      <div className="pb pb--solo">
        <div className="pb-entra">
          <Login
            iniciar={iniciarSesion}
            alEntrar={(s) => {
              setSesion(s);
              setPaso(s.rolActivo === 'COORDINADOR' ? { en: 'admin' } : { en: 'inicio' });
            }}
            pista="Conectado al backend · user / user o admin / admin"
          />
        </div>
      </div>
    );
  }

  const subpruebas: SubpruebaConfig[] = (() => {
    const todas = [...(test?.subpruebas ?? [])].sort((a, b) => a.orden - b.orden);
    if (!evaluacion) return todas;
    return todas.filter((s) => evaluacion.subpruebas.some((e) => e.codigo === s.codigo));
  })();
  const configDe = (codigo: string) => subpruebas.find((s) => s.codigo === codigo);
  const nombres = Object.fromEntries(subpruebas.map((s) => [s.codigo, s.nombre]));
  const aplicando = ['instrucciones', 'subprueba', 'espera', 'transicion'].includes(paso.en);
  const actual = 'codigo' in paso ? paso.codigo : null;

  const pantalla: ReactNode = (() => {
    switch (paso.en) {
      case 'admin':
        return <PanelAdminApi />;
      case 'inicio':
        return (
          <Inicio
            sesion={sesion}
            subpruebas={test ? [...test.subpruebas] : []}
            alAplicar={() => void responder()}
            alRevisar={() => void revisar()}
          />
        );
      case 'cargando':
        return (
          <Hoja angosta>
            <div className="pb-centro">
              <span className="pb-anillo" aria-hidden="true" />
              <p className="pb-sub">Cargando…</p>
            </div>
          </Hoja>
        );
      case 'aviso':
        return (
          <Hoja angosta>
            <div className="pb-centro">
              <h1 className="pb-titulo">{paso.titulo}</h1>
              <p className="pb-sub">{paso.texto}</p>
              <button
                className="pb-boton pb-boton--suave pb-espacio"
                type="button"
                onClick={() => setPaso({ en: 'inicio' })}
              >
                Volver al inicio
              </button>
            </div>
          </Hoja>
        );
      case 'portada':
        return (
          <Portada
            nombre={test?.nombre ?? 'Batería'}
            subpruebas={subpruebas}
            alComenzar={() => void continuar()}
          />
        );
      case 'instrucciones': {
        const config = configDe(paso.codigo);
        if (!config) return null;
        return (
          <Instrucciones
            datos={paso.datos}
            subprueba={config}
            alEmpezar={() => void empezar(paso.codigo)}
          />
        );
      }
      case 'subprueba': {
        const id = evaluacion!.id;
        const terminar = (porTiempo: boolean) =>
          porTiempo
            ? void cerrarYSeguir(paso.codigo)
            : setPaso({ en: 'espera', codigo: paso.codigo });
        return paso.codigo === 'FV' ? (
          <FluidezVerbal
            letra={paso.letra ?? 'M'}
            maximo={configDe('FV')?.maximoEntradas ?? 75}
            palabrasIniciales={paso.datos.palabras ?? []}
            segundosIniciales={paso.datos.segundosRestantes}
            alTerminar={terminar}
            alCambiar={(palabras) => void api.palabras(id, 'FV', palabras).catch(() => undefined)}
          />
        ) : (
          <Subprueba
            datos={paso.datos}
            nombre={nombres[paso.codigo] ?? paso.codigo}
            alTerminar={terminar}
            alResponder={(preguntaId, opcion) => api.responder(id, paso.codigo, preguntaId, opcion)}
          />
        );
      }
      case 'espera':
        return (
          <EsperaCierre
            nombre={nombres[paso.codigo] ?? paso.codigo}
            alCerrar={() => void cerrarYSeguir(paso.codigo)}
            alRevisar={() => void abrirSubprueba(evaluacion!.id, paso.codigo)}
          />
        );
      case 'transicion':
        return (
          <Transicion
            estados={evaluacion?.subpruebas ?? []}
            nombres={nombres}
            porTiempo={false}
            alContinuar={() => void continuar()}
          />
        );
      case 'cierre':
        return <Cierre alSalir={() => setPaso({ en: 'inicio' })} />;
      case 'perfil':
        return (
          <Perfil
            resultado={paso.resultado}
            alVolver={() => setPaso({ en: 'inicio' })}
            alRevisar={() =>
              void api.borrador(paso.evaluacionId).then((b) => abrirRevision(paso.evaluacionId, b))
            }
          />
        );
      case 'revision': {
        const { evaluacionId, borrador } = paso;
        return (
          <Revision
            borrador={borrador}
            alDecidir={(respuestaId, decision) =>
              api.revisarPalabra(evaluacionId, borrador.calificacionId!, respuestaId, decision)
            }
            alPublicar={async () => {
              const r = await api.recalcular(evaluacionId, 'Revisión de Fluidez Verbal');
              await api.publicar(evaluacionId, r.calificacionId, paso.vigente);
              setPaso({ en: 'perfil', evaluacionId, resultado: await api.resultado(evaluacionId) });
            }}
          />
        );
      }
    }
  })();

  const hechas = evaluacion?.subpruebas.filter((s) => s.estado === 'CERRADA').length ?? 0;

  return (
    <div className="pb">
      <header className="pb-barra-sup">
        <button
          type="button"
          className="pb-barra-marca"
          onClick={() =>
            !aplicando &&
            setPaso(sesion.rolActivo === 'COORDINADOR' ? { en: 'admin' } : { en: 'inicio' })
          }
          aria-label="Inicio"
        >
          <Marca />
        </button>
        {aplicando && evaluacion ? (
          <div
            className="pb-avance"
            aria-label={`${hechas} de ${evaluacion.subpruebas.length} subpruebas`}
          >
            {evaluacion.subpruebas.map((s) => (
              <span
                key={s.codigo}
                data-estado={
                  s.estado === 'CERRADA' ? 'hecha' : s.codigo === actual ? 'actual' : 'pendiente'
                }
              />
            ))}
          </div>
        ) : null}
        {aplicando && actual ? (
          <button type="button" className="pb-saltar" onClick={() => void cerrarYSeguir(actual)}>
            Saltar sección ›
          </button>
        ) : (
          <div className="pb-usuario">
            <span className="pb-chip">Conectado al backend</span>
            <span className="pb-avatar" aria-hidden="true">
              {sesion.correo.slice(0, 1).toUpperCase()}
            </span>
            <button type="button" className="pb-enlace" onClick={salir}>
              Salir
            </button>
          </div>
        )}
      </header>
      <main className="pb-escenario">
        <div className="pb-entra" key={paso.en + (actual ?? '')}>
          {pantalla}
        </div>
      </main>
    </div>
  );
}

function PanelAdminApi() {
  const admin = useAdminApi();
  return <PanelAdmin admin={admin} />;
}
