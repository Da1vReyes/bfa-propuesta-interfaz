import './propuesta.css';
import { useEffect, useState } from 'react';
import type { Sesion } from '../../acceso/tipos';
import type { SubpruebaEstado } from '../api/tipos';
import {
  CUENTAS_DEMO,
  FV_EJEMPLO,
  PREGUNTAS_EJEMPLO,
  RESULTADO_EJEMPLO,
  RESULTADO_PUBLICADO,
  REVISION_EJEMPLO,
  SUBPRUEBAS_DEMO,
  TEST_EJEMPLO,
  iniciarSesionDemo,
  instruccionesDe,
} from './datosEjemplo';
import {
  Cierre,
  EsperaCierre,
  FluidezVerbal,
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
import { useAdmin } from './admin';
import { PanelAdmin } from './pantallasAdmin';

/** Dónde está la persona. El flujo real lo deriva de E4; aquí vive en sessionStorage. */
type Paso =
  | { en: 'inicio' }
  | { en: 'portada' }
  | { en: 'instrucciones'; i: number }
  | { en: 'subprueba'; i: number }
  | { en: 'espera'; i: number }
  | { en: 'transicion'; i: number; porTiempo: boolean }
  | { en: 'cierre' }
  | { en: 'perfil'; publicado: boolean }
  | { en: 'revision' }
  | { en: 'admin' };

interface Estado {
  sesion: Sesion | null;
  paso: Paso;
}

const CLAVE = 'bfa-propuesta';
const INICIAL: Estado = { sesion: null, paso: { en: 'inicio' } };

function leer(): Estado {
  try {
    return (JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Estado | null) ?? INICIAL;
  } catch {
    return INICIAL;
  }
}

const SUBPRUEBAS = TEST_EJEMPLO.subpruebas.filter((s) => SUBPRUEBAS_DEMO.includes(s.codigo));
const NOMBRES = Object.fromEntries(SUBPRUEBAS.map((s) => [s.codigo, s.nombre]));

/** Lo que devolvería E4 con `cerradas` subpruebas terminadas. */
const estados = (cerradas: number): SubpruebaEstado[] =>
  SUBPRUEBAS.map((s, i) => ({
    codigo: s.codigo,
    estado: i < cerradas ? 'CERRADA' : i === cerradas ? 'ACTIVA' : 'PENDIENTE',
  }));

const enAplicacion = (p: Paso) =>
  p.en === 'instrucciones' || p.en === 'subprueba' || p.en === 'espera' || p.en === 'transicion';

/** Propuesta de interfaz de BFA: login y flujo completo con datos de ejemplo, sin backend. */
export function PropuestaBfa() {
  const [{ sesion, paso }, setEstado] = useState<Estado>(leer);
  const admin = useAdmin();
  // Cambia al tocar el logo para que el panel vuelva a su inicio.
  const [vueltas, setVueltas] = useState(0);
  useEffect(() => {
    sessionStorage.setItem(CLAVE, JSON.stringify({ sesion, paso }));
  }, [sesion, paso]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [paso]);

  const ir = (p: Paso) => setEstado((e) => ({ ...e, paso: p }));
  const salir = () => setEstado(INICIAL);
  /** El coordinador entra a la administración; el resto, a elegir qué hacer. */
  const casa = (s: Sesion | null): Paso => ({
    en: s?.rolActivo === 'COORDINADOR' ? 'admin' : 'inicio',
  });
  const siguienteDe = (i: number): Paso =>
    i + 1 < SUBPRUEBAS.length ? { en: 'instrucciones', i: i + 1 } : { en: 'cierre' };

  if (!sesion) {
    return (
      <div className="pb pb--solo">
        <div className="pb-entra">
          <Login
            iniciar={iniciarSesionDemo}
            alEntrar={(s) => setEstado({ sesion: s, paso: casa(s) })}
            pista={`Demo · ${CUENTAS_DEMO.map((c) => `${c.usuario} / ${c.contrasena}`).join(' o ')}`}
          />
        </div>
      </div>
    );
  }

  const i = 'i' in paso ? paso.i : 0;
  const sub = SUBPRUEBAS[i];

  const pantalla = (() => {
    switch (paso.en) {
      case 'inicio':
        return (
          <Inicio
            sesion={sesion}
            subpruebas={SUBPRUEBAS}
            alAplicar={() => ir({ en: 'portada' })}
            alRevisar={() => ir({ en: 'perfil', publicado: false })}
          />
        );
      case 'portada':
        return (
          <Portada
            nombre={TEST_EJEMPLO.nombre}
            subpruebas={SUBPRUEBAS}
            alComenzar={() => ir({ en: 'instrucciones', i: 0 })}
          />
        );
      case 'instrucciones':
        return (
          <Instrucciones
            datos={instruccionesDe(sub.codigo)}
            subprueba={sub}
            alEmpezar={() => ir({ en: 'subprueba', i })}
          />
        );
      case 'subprueba': {
        const ultima = i + 1 >= SUBPRUEBAS.length;
        const terminar = (porTiempo: boolean) =>
          ir(
            !porTiempo
              ? { en: 'espera', i }
              : ultima
                ? { en: 'cierre' }
                : { en: 'transicion', i, porTiempo },
          );
        return sub.codigo === 'FV' ? (
          <FluidezVerbal
            letra={FV_EJEMPLO.letraInicial}
            maximo={FV_EJEMPLO.maximoEntradas}
            palabrasIniciales={FV_EJEMPLO.palabras}
            segundosIniciales={sub.tiempoLimiteSegundos ?? 0}
            alTerminar={terminar}
          />
        ) : (
          <Subprueba
            datos={PREGUNTAS_EJEMPLO[sub.codigo]}
            nombre={sub.nombre}
            alTerminar={terminar}
          />
        );
      }
      case 'espera':
        return (
          <EsperaCierre
            nombre={sub.nombre}
            alCerrar={() =>
              ir(
                i + 1 < SUBPRUEBAS.length
                  ? { en: 'transicion', i, porTiempo: false }
                  : { en: 'cierre' },
              )
            }
            alRevisar={() => ir({ en: 'subprueba', i })}
          />
        );
      case 'transicion':
        return (
          <Transicion
            estados={estados(i + 1)}
            nombres={NOMBRES}
            porTiempo={paso.porTiempo}
            alContinuar={() => ir(siguienteDe(i))}
          />
        );
      case 'cierre':
        return <Cierre alSalir={() => ir({ en: 'inicio' })} />;
      case 'perfil':
        return (
          <Perfil
            resultado={paso.publicado ? RESULTADO_PUBLICADO : RESULTADO_EJEMPLO}
            alVolver={() => ir({ en: 'inicio' })}
            alRevisar={() => ir({ en: 'revision' })}
          />
        );
      case 'admin':
        return <PanelAdmin key={vueltas} admin={admin} />;
      case 'revision':
        return (
          <Revision
            borrador={REVISION_EJEMPLO}
            alPublicar={() => ir({ en: 'perfil', publicado: true })}
          />
        );
    }
  })();

  // Durante la aplicación la persona no ve navegación (igual que Plantilla.tsx), solo su avance.
  const aplicando = enAplicacion(paso);
  const hechas = paso.en === 'transicion' || paso.en === 'espera' ? i + 1 : i;

  return (
    <div className="pb">
      <header className="pb-barra-sup">
        <button
          type="button"
          className="pb-barra-marca"
          onClick={() => {
            if (aplicando) return;
            ir(casa(sesion));
            setVueltas((v) => v + 1);
          }}
          aria-label="Inicio"
        >
          <Marca />
        </button>
        {aplicando ? (
          <div className="pb-avance" aria-label={`Subprueba ${i + 1} de ${SUBPRUEBAS.length}`}>
            {SUBPRUEBAS.map((s, n) => (
              <span
                key={s.codigo}
                data-estado={n < hechas ? 'hecha' : n === i ? 'actual' : 'pendiente'}
              />
            ))}
          </div>
        ) : null}
        {aplicando ? (
          // Solo en la demo: salta a la siguiente subprueba para recorrer el flujo rápido.
          <button type="button" className="pb-saltar" onClick={() => ir(siguienteDe(i))}>
            Saltar sección ›
          </button>
        ) : (
          <div className="pb-usuario">
            <span className="pb-chip">Datos de ejemplo</span>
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
        <div className="pb-entra" key={JSON.stringify(paso)}>
          {pantalla}
        </div>
      </main>
    </div>
  );
}
