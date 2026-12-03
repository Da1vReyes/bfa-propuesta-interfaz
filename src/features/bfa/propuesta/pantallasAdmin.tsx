import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { EstadoVersion } from '../../administracion/tipos';
import { formatoTiempo } from '../vistas/formato';
import {
  faltantes,
  totalSubpruebasDemo,
  type Admin,
  type AlumnoAdmin,
  type PreguntaAdmin,
  type SubpruebaAdmin,
  type TestAdmin,
} from './admin';
import { RESULTADO_PUBLICADO, SUBPRUEBAS_DEMO, TEST_EJEMPLO } from './datosEjemplo';
import { Hoja, Perfil, VistaPregunta } from './pantallas';

// Panel de administración (rol Coordinador). Presentacional sobre `useAdmin`; para conectarlo,
// cada acción se cambia por su endpoint (E18–E31) sin tocar las pantallas.

type Filtro = 'todos' | 'curso' | 'terminaron' | 'sin-empezar';

type Vista =
  | { en: 'resumen' }
  | { en: 'tests' }
  | { en: 'alumnos'; filtro?: Filtro }
  | { en: 'test'; id: number }
  | { en: 'subprueba'; id: number; codigo: string }
  | { en: 'alumno'; id: number }
  | { en: 'resultados'; id: number };

const ETIQUETA_VERSION: Record<EstadoVersion, string> = {
  BORRADOR: 'Borrador',
  PUBLICADA: 'Publicada',
  RETIRADA: 'Retirada',
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Las alternativas de figura guardan la ruta del recurso en el texto. */
const esFigura = (texto: string) => texto.startsWith('/material/');

/* ---------- Piezas ---------- */

/** Capas flotantes (modal, aviso) van a la raíz de la propuesta para no heredar animaciones. */
const flotante = (nodo: ReactNode) =>
  createPortal(nodo, document.querySelector('.pb') ?? document.body);

function Estado({ estado }: { estado: EstadoVersion }) {
  return (
    <span className="pb-estado" data-estado={estado}>
      {ETIQUETA_VERSION[estado]}
    </span>
  );
}

function Fila({ children, alPulsar }: { children: ReactNode; alPulsar: () => void }) {
  return (
    <li>
      <button type="button" className="pb-fila" onClick={alPulsar}>
        {children}
        <span className="pb-chevron" aria-hidden="true">
          ›
        </span>
      </button>
    </li>
  );
}

function Confirmar({
  texto,
  accion,
  alConfirmar,
  alCancelar,
}: {
  texto: string;
  accion: string;
  alConfirmar: () => void;
  alCancelar: () => void;
}) {
  return (
    <div className="pb-confirmar pb-entra" role="alertdialog" aria-label={texto}>
      <span>{texto}</span>
      <div className="pb-acciones">
        <button className="pb-boton pb-boton--suave" type="button" onClick={alCancelar}>
          Cancelar
        </button>
        <button className="pb-boton" type="button" onClick={alConfirmar}>
          {accion}
        </button>
      </div>
    </div>
  );
}

function Campo({
  etiqueta,
  ...entrada
}: { etiqueta: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="pb-campo">
      <span>{etiqueta}</span>
      <input className="pb-entrada" {...entrada} />
    </label>
  );
}

function Interruptor({
  activo,
  etiqueta,
  alCambiar,
}: {
  activo: boolean;
  etiqueta: string;
  alCambiar: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      className="pb-interruptor"
      onClick={alCambiar}
    >
      <span />
    </button>
  );
}

function Segmentado<T extends string>({
  opciones,
  valor,
  alCambiar,
  etiqueta,
}: {
  opciones: { valor: T; texto: string }[];
  valor: T;
  alCambiar: (v: T) => void;
  etiqueta: string;
}) {
  return (
    <div className="pb-segmentado" role="tablist" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="tab"
          aria-selected={o.valor === valor}
          onClick={() => alCambiar(o.valor)}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/** Aviso flotante, con «Deshacer» cuando lo último fue borrar algo. */
function Aviso({
  texto,
  deshacer,
  alCerrar,
}: {
  texto: string;
  deshacer?: () => void;
  alCerrar: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(alCerrar, 5000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);
  return flotante(
    <div className="pb-aviso-flotante" role="status">
      <span>{texto}</span>
      {deshacer && (
        <button type="button" onClick={deshacer}>
          Deshacer
        </button>
      )}
    </div>,
  );
}

/* ---------- Panel ---------- */

export function PanelAdmin({ admin }: { admin: Admin }) {
  const [vista, setVista] = useState<Vista>({ en: 'resumen' });
  const [aviso, setAviso] = useState<string | null>(null);
  const test = 'id' in vista ? admin.estado.tests.find((t) => t.id === vista.id) : undefined;
  const alumno = 'id' in vista ? admin.estado.alumnos.find((a) => a.id === vista.id) : undefined;
  /** `deshacible` solo después de borrar algo; si no, se olvida lo que había para deshacer. */
  useEffect(() => {
    if (admin.error) setAviso(admin.error);
  }, [admin.error]);
  const avisar = (texto: string, deshacible = false) => {
    if (!deshacible) admin.olvidarDeshacer();
    setAviso(texto);
  };

  const contenido = (() => {
    switch (vista.en) {
      case 'test':
        if (!test) break;
        return (
          <DetalleTest
            test={test}
            admin={admin}
            avisar={avisar}
            alAbrir={(codigo) => setVista({ en: 'subprueba', id: test.id, codigo })}
            alEliminar={() => {
              admin.eliminarTest(test.id);
              avisar(`${test.nombre} eliminado`, true);
              setVista({ en: 'tests' });
            }}
          />
        );
      case 'subprueba': {
        const sub = test?.subpruebas.find((s) => s.codigo === vista.codigo);
        if (!test || !sub) break;
        return <Preguntas test={test} sub={sub} admin={admin} avisar={avisar} />;
      }
      case 'alumno':
        if (!alumno) break;
        return (
          <DetalleAlumno
            alumno={alumno}
            admin={admin}
            avisar={avisar}
            alVerResultados={() => setVista({ en: 'resultados', id: alumno.id })}
            alQuitar={() => {
              admin.eliminarAlumno(alumno.id);
              avisar(`${alumno.nombres} ya no está en la lista`, true);
              setVista({ en: 'alumnos' });
            }}
          />
        );
      case 'resultados':
        if (!alumno) break;
        if (admin.resultadoDe && alumno.evaluacion?.id)
          return (
            <ResultadoAlumno
              cargar={() => admin.resultadoDe!(alumno.evaluacion!.id!)}
              alVolver={() => setVista({ en: 'alumno', id: alumno.id })}
              nombre={alumno.nombres}
            />
          );
        return (
          <Perfil
            resultado={RESULTADO_PUBLICADO}
            alVolver={() => setVista({ en: 'alumno', id: alumno.id })}
            textoVolver={`Volver a ${alumno.nombres}`}
          />
        );
      case 'alumnos':
        return (
          <Alumnos
            admin={admin}
            filtroInicial={vista.filtro ?? 'todos'}
            alAbrir={(id) => setVista({ en: 'alumno', id })}
          />
        );
      case 'tests':
        return <ListaTests admin={admin} alAbrir={(id) => setVista({ en: 'test', id })} />;
      case 'resumen':
        return <Resumen admin={admin} ir={setVista} />;
    }
    return <Resumen admin={admin} ir={setVista} />;
  })();

  const arriba = vista.en === 'resumen' || vista.en === 'tests' || vista.en === 'alumnos';
  const atras: { texto: string; vista: Vista } =
    vista.en === 'subprueba'
      ? { texto: test?.nombre ?? 'Test', vista: { en: 'test', id: vista.id } }
      : vista.en === 'resultados'
        ? { texto: alumno?.nombres ?? 'Alumno', vista: { en: 'alumno', id: vista.id } }
        : vista.en === 'alumno'
          ? { texto: 'Alumnos', vista: { en: 'alumnos' } }
          : { texto: 'Tests', vista: { en: 'tests' } };

  return (
    <div className="pb-admin">
      <div className="pb-admin-cabeza">
        {arriba ? (
          <Segmentado
            etiqueta="Administración"
            valor={vista.en}
            alCambiar={(en) => setVista({ en } as Vista)}
            opciones={[
              { valor: 'resumen', texto: 'Resumen' },
              { valor: 'tests', texto: 'Tests' },
              { valor: 'alumnos', texto: 'Alumnos' },
            ]}
          />
        ) : (
          <button
            type="button"
            className="pb-enlace pb-atras"
            onClick={() => setVista(atras.vista)}
          >
            ‹ {atras.texto}
          </button>
        )}
      </div>
      <div className="pb-entra" key={JSON.stringify(vista)}>
        {contenido}
      </div>
      {aviso && (
        <Aviso
          key={aviso}
          texto={aviso}
          deshacer={
            admin.puedeDeshacer
              ? () => {
                  admin.deshacer();
                  setAviso(null);
                }
              : undefined
          }
          alCerrar={() => {
            setAviso(null);
            admin.olvidarDeshacer();
          }}
        />
      )}
    </div>
  );
}

/* ---------- Resumen ---------- */

function Resumen({ admin, ir }: { admin: Admin; ir: (v: Vista) => void }) {
  const { tests, alumnos } = admin.estado;
  const publicados = tests.filter((t) => t.version.estado === 'PUBLICADA').length;
  const preguntas = tests.reduce(
    (n, t) => n + t.subpruebas.reduce((m, s) => m + s.preguntas.length, 0),
    0,
  );
  const terminaron = alumnos.filter((a) => a.evaluacion?.estado === 'FINALIZADA').length;
  const enCurso = alumnos.filter((a) => a.evaluacion?.estado === 'EN_CURSO').length;
  const sinAcceso = alumnos.filter((a) => !a.habilitado).length;

  const pendientes: { texto: string; detalle: string; vista: Vista }[] = [
    ...tests
      .filter((t) => t.version.estado === 'BORRADOR')
      .map((t) => {
        const f = faltantes(t);
        return {
          texto: t.nombre,
          detalle: f.length
            ? `En borrador · ${plural(f.length, 'cosa', 'cosas')} antes de publicar`
            : 'En borrador · listo para publicar',
          vista: { en: 'test', id: t.id } as Vista,
        };
      }),
    ...(enCurso
      ? [
          {
            texto: `${plural(enCurso, 'alumno va', 'alumnos van')} en curso`,
            detalle: 'Mira dónde va cada uno',
            vista: { en: 'alumnos', filtro: 'curso' } as Vista,
          },
        ]
      : []),
    ...(sinAcceso
      ? [
          {
            texto: `${plural(sinAcceso, 'alumno', 'alumnos')} sin acceso`,
            detalle: 'No pueden iniciar la batería',
            vista: { en: 'alumnos' } as Vista,
          },
        ]
      : []),
  ];

  const cifras = [
    { n: `${publicados} de ${tests.length}`, texto: 'tests publicados' },
    { n: String(preguntas), texto: 'preguntas en total' },
    { n: `${terminaron} de ${alumnos.length}`, texto: 'alumnos terminaron' },
  ];

  return (
    <Hoja>
      <p className="pb-etiqueta">Administración · periodo 2026-1</p>
      <h1 className="pb-titulo">Resumen</h1>
      <div className="pb-cifras">
        {cifras.map((c) => (
          <div key={c.texto}>
            <strong className="pb-num">{c.n}</strong>
            <span>{c.texto}</span>
          </div>
        ))}
      </div>
      <h2 className="pb-seccion">Para atender</h2>
      {pendientes.length === 0 ? (
        <p className="pb-vacio">Todo al día.</p>
      ) : (
        <ul className="pb-filas">
          {pendientes.map((p) => (
            <Fila key={p.texto} alPulsar={() => ir(p.vista)}>
              <span className="pb-fila-texto">
                <strong>{p.texto}</strong>
                <span className="pb-tenue">{p.detalle}</span>
              </span>
            </Fila>
          ))}
        </ul>
      )}
    </Hoja>
  );
}

/* ---------- Tests ---------- */

function ListaTests({ admin, alAbrir }: { admin: Admin; alAbrir: (id: number) => void }) {
  const [creando, setCreando] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const listo = codigo.trim() && nombre.trim();
  return (
    <Hoja
      pie={
        creando ? undefined : (
          <>
            <span className="pb-nota">{plural(admin.estado.tests.length, 'test', 'tests')}</span>
            <button className="pb-boton" type="button" onClick={() => setCreando(true)}>
              Nuevo test
            </button>
          </>
        )
      }
    >
      <p className="pb-etiqueta">Administración</p>
      <h1 className="pb-titulo">Tests</h1>
      {creando && (
        <form
          className="pb-tarjeta-form pb-entra"
          onSubmit={(e) => {
            e.preventDefault();
            if (listo)
              void Promise.resolve(
                admin.crearTest(codigo.trim().toUpperCase(), nombre.trim()),
              ).then(alAbrir);
          }}
        >
          <div className="pb-campos-fila">
            <Campo
              etiqueta="Código"
              value={codigo}
              autoFocus
              placeholder="BFA"
              onChange={(e) => setCodigo(e.target.value)}
            />
            <Campo
              etiqueta="Nombre"
              value={nombre}
              placeholder="Nombre del test"
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>
          <div className="pb-acciones pb-acciones--fin">
            <button
              className="pb-boton pb-boton--suave"
              type="button"
              onClick={() => setCreando(false)}
            >
              Cancelar
            </button>
            <button className="pb-boton" type="submit" disabled={!listo}>
              Crear
            </button>
          </div>
        </form>
      )}
      {admin.estado.tests.length === 0 && !creando && (
        <p className="pb-vacio">No hay tests. Crea el primero.</p>
      )}
      <ul className="pb-filas">
        {admin.estado.tests.map((t) => {
          const preguntas = t.subpruebas.reduce((n, s) => n + s.preguntas.length, 0);
          return (
            <Fila key={t.id} alPulsar={() => alAbrir(t.id)}>
              <span className="pb-fila-texto">
                <strong>{t.nombre}</strong>
                <span className="pb-tenue">
                  {t.codigo} · {plural(t.subpruebas.length, 'subprueba', 'subpruebas')} ·{' '}
                  {plural(preguntas, 'pregunta', 'preguntas')} · versión {t.version.numero}
                </span>
              </span>
              <Estado estado={t.version.estado} />
            </Fila>
          );
        })}
      </ul>
    </Hoja>
  );
}

function DetalleTest({
  test,
  admin,
  avisar,
  alAbrir,
  alEliminar,
}: {
  test: TestAdmin;
  admin: Admin;
  avisar: (texto: string, deshacible?: boolean) => void;
  alAbrir: (codigo: string) => void;
  alEliminar: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const { estado, numero } = test.version;
  const falta = faltantes(test);
  const borrador = estado === 'BORRADOR';

  return (
    <Hoja
      pie={
        confirmando ? (
          <Confirmar
            texto={`Se elimina ${test.nombre} con sus preguntas.`}
            accion="Eliminar"
            alConfirmar={alEliminar}
            alCancelar={() => setConfirmando(false)}
          />
        ) : (
          <>
            <button
              className="pb-enlace pb-enlace--peligro"
              type="button"
              onClick={() => setConfirmando(true)}
            >
              Eliminar test
            </button>
            <div className="pb-acciones">
              {estado === 'PUBLICADA' && (
                <button
                  className="pb-boton pb-boton--suave"
                  type="button"
                  onClick={() => {
                    admin.cambiarVersion(test.id, 'retirar');
                    avisar(`Versión ${numero} retirada`);
                  }}
                >
                  Retirar
                </button>
              )}
              {borrador ? (
                <button
                  className="pb-boton"
                  type="button"
                  disabled={falta.length > 0}
                  onClick={() => {
                    admin.cambiarVersion(test.id, 'publicar');
                    avisar(`Versión ${numero} publicada`);
                  }}
                >
                  Publicar
                </button>
              ) : (
                <button
                  className="pb-boton"
                  type="button"
                  onClick={() => {
                    admin.cambiarVersion(test.id, 'nueva');
                    avisar(`Versión ${numero + 1} abierta en borrador`);
                  }}
                >
                  Abrir versión nueva
                </button>
              )}
            </div>
          </>
        )
      }
    >
      <div className="pb-titulo-fila">
        <p className="pb-etiqueta">Versión {numero}</p>
        <Estado estado={estado} />
      </div>
      <h1 className="pb-titulo">{test.nombre || 'Sin nombre'}</h1>
      <p className="pb-sub">
        {borrador
          ? 'En borrador. Edita lo que necesites y publícalo cuando esté listo.'
          : estado === 'PUBLICADA'
            ? 'Publicada: es la que se aplica. Para cambiar preguntas, abre una versión nueva.'
            : 'Retirada: ya no se aplica.'}
      </p>

      {borrador && (
        <div className="pb-revisar">
          {falta.length === 0 ? (
            <p className="pb-revisar-ok">
              <span aria-hidden="true">✓</span> Listo para publicar.
            </p>
          ) : (
            <>
              <p className="pb-etiqueta">Antes de publicar</p>
              <ul>
                {falta.map((f) => (
                  <li key={f.codigo}>
                    <button type="button" className="pb-enlace" onClick={() => alAbrir(f.codigo)}>
                      {f.texto} ›
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="pb-campos-fila pb-espacio-arriba">
        <Campo
          etiqueta="Código"
          value={test.codigo}
          onChange={(e) => admin.renombrarTest(test.id, { codigo: e.target.value.toUpperCase() })}
        />
        <Campo
          etiqueta="Nombre"
          value={test.nombre}
          onChange={(e) => admin.renombrarTest(test.id, { nombre: e.target.value })}
        />
      </div>
      <h2 className="pb-seccion">Subpruebas</h2>
      <ul className="pb-filas">
        {test.subpruebas.map((s, i) => {
          const sinClave = s.preguntas.filter((p) => !p.clave).length;
          return (
            <Fila key={s.codigo} alPulsar={() => alAbrir(s.codigo)}>
              <span className="pb-orden-n">{i + 1}</span>
              <span className="pb-fila-texto">
                <strong>{s.nombre}</strong>
                <span className="pb-tenue">
                  {s.opciones === null
                    ? 'Respuesta libre'
                    : plural(s.preguntas.length, 'pregunta', 'preguntas')}{' '}
                  · {formatoTiempo(s.tiempoLimiteSegundos)}
                  {sinClave > 0 && ` · ${sinClave} sin respuesta correcta`}
                </span>
              </span>
            </Fila>
          );
        })}
      </ul>
    </Hoja>
  );
}

/* ---------- Preguntas ---------- */

const letras = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));

/** Una pregunta del panel en el formato de E6, para dibujarla como la ve la persona. */
const comoE6 = (p: Omit<PreguntaAdmin, 'id'>) => ({
  enunciado: p.enunciado,
  recursoUrl: p.recursoRef ?? null,
  opciones: p.opciones.map((o) =>
    esFigura(o.texto) ? { letra: o.letra, texto: o.letra, recursoUrl: o.texto } : o,
  ),
});

/** Vista previa: la subprueba tal como la ve la persona, con la respuesta correcta marcada. */
function VistaPrevia({
  sub,
  preguntas,
  alCerrar,
}: {
  sub: SubpruebaAdmin;
  preguntas: Omit<PreguntaAdmin, 'id'>[];
  alCerrar: () => void;
}) {
  const [i, setI] = useState(0);
  const [elegida, setElegida] = useState<string | null>(null);
  const p = preguntas[i];
  useEffect(() => {
    const cerrar = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', cerrar);
    return () => window.removeEventListener('keydown', cerrar);
  }, [alCerrar]);
  const ir = (n: number) => {
    setI(n);
    setElegida(null);
  };
  return flotante(
    <div className="pb-modal" role="dialog" aria-modal="true" aria-label="Vista previa">
      <button type="button" className="pb-modal-fondo" aria-label="Cerrar" onClick={alCerrar} />
      <div className="pb-modal-hoja pb-entra">
        <Hoja
          arriba={
            <>
              <span className="pb-tenue">{sub.nombre} · vista previa</span>
              <button type="button" className="pb-enlace" onClick={alCerrar}>
                Cerrar
              </button>
            </>
          }
          pie={
            <>
              <span className="pb-nota">
                {elegida
                  ? elegida === p.clave
                    ? '✓ Esa es la correcta'
                    : `La correcta es ${p.clave ?? '—'}`
                  : `Pregunta ${i + 1} de ${preguntas.length}`}
              </span>
              <div className="pb-acciones">
                {i > 0 && (
                  <button
                    className="pb-boton pb-boton--suave"
                    type="button"
                    onClick={() => ir(i - 1)}
                  >
                    Anterior
                  </button>
                )}
                {i < preguntas.length - 1 && (
                  <button className="pb-boton" type="button" onClick={() => ir(i + 1)}>
                    Siguiente
                  </button>
                )}
              </div>
            </>
          }
        >
          <div className="pb-entra" key={i}>
            <VistaPregunta
              codigo={sub.codigo}
              pregunta={comoE6(p)}
              elegida={elegida}
              alElegir={setElegida}
            />
          </div>
        </Hoja>
      </div>
    </div>,
  );
}

function Preguntas({
  test,
  sub,
  admin,
  avisar,
}: {
  test: TestAdmin;
  sub: SubpruebaAdmin;
  admin: Admin;
  avisar: (texto: string, deshacible?: boolean) => void;
}) {
  const editable = test.version.estado === 'BORRADOR';
  const [editando, setEditando] = useState<PreguntaAdmin | 'nueva' | null>(null);
  const [previa, setPrevia] = useState<Omit<PreguntaAdmin, 'id'>[] | null>(null);
  const sinClave = sub.preguntas.filter((p) => !p.clave).length;
  const total = sub.preguntas.length;

  return (
    <>
      <Hoja
        pie={
          sub.opciones !== null && !editando ? (
            <>
              <span className="pb-nota">
                {total === 0
                  ? 'Sin preguntas todavía'
                  : sinClave
                    ? `${sinClave} sin respuesta correcta`
                    : 'Todas tienen respuesta correcta'}
              </span>
              <div className="pb-acciones">
                {total > 0 && (
                  <button
                    className="pb-boton pb-boton--suave"
                    type="button"
                    onClick={() => setPrevia(sub.preguntas)}
                  >
                    Vista previa
                  </button>
                )}
                {editable && (
                  <button className="pb-boton" type="button" onClick={() => setEditando('nueva')}>
                    Agregar pregunta
                  </button>
                )}
              </div>
            </>
          ) : undefined
        }
      >
        <p className="pb-etiqueta">
          {test.codigo} · {sub.codigo}
        </p>
        <h1 className="pb-titulo">{sub.nombre}</h1>
        {!editable && (
          <div className="pb-aviso">
            <span>
              Esta versión está {ETIQUETA_VERSION[test.version.estado].toLowerCase()}. Para editar,
              abre una versión nueva.
            </span>
            <button
              className="pb-boton pb-boton--suave"
              type="button"
              onClick={() => {
                admin.cambiarVersion(test.id, 'nueva');
                avisar(`Versión ${test.version.numero + 1} abierta en borrador`);
              }}
            >
              Abrir versión nueva
            </button>
          </div>
        )}
        <div className="pb-campos-fila pb-espacio-arriba">
          <Campo
            etiqueta="Tiempo (minutos)"
            type="number"
            min={1}
            disabled={!editable}
            value={sub.tiempoLimiteSegundos === null ? '' : sub.tiempoLimiteSegundos / 60}
            onChange={(e) =>
              admin.cambiarSubprueba(test.id, sub.codigo, {
                tiempoLimiteSegundos: Math.max(1, Number(e.target.value)) * 60,
              })
            }
          />
          <Campo
            etiqueta="Alternativas por pregunta"
            value={sub.opciones ?? 'Respuesta libre'}
            disabled
            readOnly
          />
        </div>
        <label className="pb-campo pb-espacio-arriba-chico">
          <span>Instrucciones</span>
          <textarea
            className="pb-entrada pb-area-texto"
            rows={2}
            disabled={!editable}
            placeholder="Lo que la persona lee antes de empezar"
            value={sub.instrucciones}
            onChange={(e) =>
              admin.cambiarSubprueba(test.id, sub.codigo, { instrucciones: e.target.value })
            }
          />
        </label>

        {sub.opciones === null ? (
          <p className="pb-sub pb-espacio-arriba">
            Respuesta libre: no lleva preguntas. La persona escribe palabras con la letra asignada.
          </p>
        ) : (
          <>
            <h2 className="pb-seccion">Preguntas</h2>
            {editando === 'nueva' && (
              <EditorPregunta
                numero={total + 1}
                alternativas={sub.opciones}
                alPrevisualizar={(p) => setPrevia([p])}
                alGuardar={(p) => {
                  admin.guardarPregunta(test.id, sub.codigo, p);
                  setEditando(null);
                  avisar('Pregunta agregada');
                }}
                alCancelar={() => setEditando(null)}
              />
            )}
            {total === 0 && editando !== 'nueva' && (
              <p className="pb-vacio">
                Todavía no hay preguntas.{editable && ' Agrega la primera.'}
              </p>
            )}
            <ol className="pb-preguntas">
              {sub.preguntas.map((p, i) =>
                editando !== 'nueva' && editando?.id === p.id ? (
                  <li key={p.id} className="pb-pregunta--editando">
                    <EditorPregunta
                      numero={p.numeroVisible}
                      alternativas={sub.opciones ?? 4}
                      inicial={p}
                      alPrevisualizar={(x) => setPrevia([x])}
                      alGuardar={(cambios) => {
                        admin.guardarPregunta(test.id, sub.codigo, { ...cambios, id: p.id });
                        setEditando(null);
                        avisar('Cambios guardados');
                      }}
                      alCancelar={() => setEditando(null)}
                    />
                  </li>
                ) : (
                  <li key={p.id} className="pb-pregunta">
                    <span className="pb-orden-n">{p.numeroVisible}</span>
                    <button
                      type="button"
                      className="pb-pregunta-texto"
                      disabled={!editable}
                      onClick={() => setEditando(p)}
                    >
                      <strong>{p.recursoRef ? 'Figura' : p.enunciado}</strong>
                      <span className="pb-tenue">
                        {p.opciones.length} alternativas ·{' '}
                        {p.clave ? `correcta: ${p.clave}` : 'sin respuesta correcta'}
                      </span>
                    </button>
                    {editable && (
                      <span className="pb-iconos">
                        <button
                          type="button"
                          aria-label={`Subir pregunta ${p.numeroVisible}`}
                          disabled={i === 0}
                          onClick={() => admin.moverPregunta(test.id, sub.codigo, p.id, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Bajar pregunta ${p.numeroVisible}`}
                          disabled={i === total - 1}
                          onClick={() => admin.moverPregunta(test.id, sub.codigo, p.id, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          aria-label={`Eliminar pregunta ${p.numeroVisible}`}
                          onClick={() => {
                            admin.eliminarPregunta(test.id, sub.codigo, p.id);
                            avisar(`Pregunta ${p.numeroVisible} eliminada`, true);
                          }}
                        >
                          ×
                        </button>
                      </span>
                    )}
                  </li>
                ),
              )}
            </ol>
          </>
        )}
      </Hoja>
      {previa && previa.length > 0 && (
        <VistaPrevia sub={sub} preguntas={previa} alCerrar={() => setPrevia(null)} />
      )}
    </>
  );
}

function EditorPregunta({
  numero,
  alternativas,
  inicial,
  alPrevisualizar,
  alGuardar,
  alCancelar,
}: {
  numero: number;
  alternativas: number;
  inicial?: PreguntaAdmin;
  alPrevisualizar: (p: Omit<PreguntaAdmin, 'id'>) => void;
  alGuardar: (p: Omit<PreguntaAdmin, 'id'>) => void;
  alCancelar: () => void;
}) {
  const [enunciado, setEnunciado] = useState(inicial?.enunciado ?? '');
  const [opciones, setOpciones] = useState(
    letras(alternativas).map(
      (letra) => inicial?.opciones.find((o) => o.letra === letra) ?? { letra, texto: '' },
    ),
  );
  const [clave, setClave] = useState<string | null>(inicial?.clave ?? null);
  const completa = Boolean(enunciado.trim() && opciones.every((o) => o.texto.trim()));
  const borrador = (): Omit<PreguntaAdmin, 'id'> => ({
    numeroVisible: numero,
    ordenPresentacion: numero,
    enunciado: enunciado.trim(),
    recursoRef: inicial?.recursoRef ?? null,
    opciones: opciones.map((o) => ({ ...o, texto: o.texto.trim() })),
    clave,
  });

  return (
    <form
      className="pb-tarjeta-form pb-entra"
      onSubmit={(e) => {
        e.preventDefault();
        if (completa) alGuardar(borrador());
      }}
    >
      <p className="pb-etiqueta">Pregunta {numero}</p>
      <Campo
        etiqueta="Enunciado"
        value={enunciado}
        autoFocus
        placeholder="Lo que verá la persona"
        onChange={(e) => setEnunciado(e.target.value)}
      />
      <p className="pb-campo-ayuda">Toca la letra de la respuesta correcta.</p>
      <div className="pb-editor-opciones">
        {opciones.map((o, i) => (
          <div key={o.letra} className="pb-editor-opcion">
            <button
              type="button"
              className="pb-letra"
              aria-pressed={clave === o.letra}
              aria-label={`Marcar ${o.letra} como correcta`}
              onClick={() => setClave(clave === o.letra ? null : o.letra)}
            >
              {o.letra}
            </button>
            {esFigura(o.texto) ? (
              <img className="pb-editor-figura" src={o.texto} alt={`Figura ${o.letra}`} />
            ) : (
              <input
                className="pb-entrada"
                value={o.texto}
                placeholder={`Alternativa ${o.letra}`}
                aria-label={`Alternativa ${o.letra}`}
                onChange={(e) =>
                  setOpciones(
                    opciones.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)),
                  )
                }
              />
            )}
          </div>
        ))}
      </div>
      <div className="pb-acciones pb-acciones--entre">
        <button
          className="pb-enlace"
          type="button"
          disabled={!completa}
          onClick={() => alPrevisualizar(borrador())}
        >
          Vista previa
        </button>
        <div className="pb-acciones">
          <button className="pb-boton pb-boton--suave" type="button" onClick={alCancelar}>
            Cancelar
          </button>
          <button className="pb-boton" type="submit" disabled={!completa}>
            Guardar
          </button>
        </div>
      </div>
    </form>
  );
}

/* ---------- Alumnos ---------- */

const NOMBRES_DEMO = TEST_EJEMPLO.subpruebas.filter((s) => SUBPRUEBAS_DEMO.includes(s.codigo));

function estadoAlumno(a: AlumnoAdmin): { texto: string; avance: number | null } {
  if (!a.evaluacion) return { texto: a.habilitado ? 'Sin empezar' : 'Sin acceso', avance: null };
  if (a.evaluacion.estado === 'FINALIZADA') return { texto: 'Terminó', avance: 1 };
  const total = a.evaluacion.total ?? totalSubpruebasDemo;
  return {
    texto: `En curso · ${a.evaluacion.cerradas} de ${total}`,
    avance: a.evaluacion.cerradas / total,
  };
}

const FILTROS: { valor: Filtro; texto: string; cumple: (a: AlumnoAdmin) => boolean }[] = [
  { valor: 'todos', texto: 'Todos', cumple: () => true },
  { valor: 'curso', texto: 'En curso', cumple: (a) => a.evaluacion?.estado === 'EN_CURSO' },
  {
    valor: 'terminaron',
    texto: 'Terminaron',
    cumple: (a) => a.evaluacion?.estado === 'FINALIZADA',
  },
  { valor: 'sin-empezar', texto: 'Sin empezar', cumple: (a) => !a.evaluacion },
];

function Alumnos({
  admin,
  filtroInicial,
  alAbrir,
}: {
  admin: Admin;
  filtroInicial: Filtro;
  alAbrir: (id: number) => void;
}) {
  const { alumnos } = admin.estado;
  const [agregando, setAgregando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const [datos, setDatos] = useState({
    identificadorInstitucional: '',
    nombres: '',
    apellidos: '',
  });
  const completo = Object.values(datos).every((v) => v.trim());

  const texto = busqueda.trim().toLowerCase();
  const cumple = FILTROS.find((f) => f.valor === filtro)?.cumple ?? (() => true);
  const visibles = alumnos.filter(
    (a) =>
      cumple(a) &&
      (!texto ||
        `${a.nombres} ${a.apellidos} ${a.identificadorInstitucional}`
          .toLowerCase()
          .includes(texto)),
  );

  return (
    <Hoja
      pie={
        agregando ? undefined : (
          <>
            <span className="pb-nota">
              {alumnos.filter((a) => a.habilitado).length} de {alumnos.length} pueden hacerlo
            </span>
            <button className="pb-boton" type="button" onClick={() => setAgregando(true)}>
              Agregar alumno
            </button>
          </>
        )
      }
    >
      <p className="pb-etiqueta">BFA · periodo 2026-1</p>
      <h1 className="pb-titulo">Alumnos</h1>

      {agregando && (
        <form
          className="pb-tarjeta-form pb-entra"
          onSubmit={(e) => {
            e.preventDefault();
            if (!completo) return;
            admin.agregarAlumno({
              identificadorInstitucional: datos.identificadorInstitucional.trim(),
              nombres: datos.nombres.trim(),
              apellidos: datos.apellidos.trim(),
            });
            setDatos({ identificadorInstitucional: '', nombres: '', apellidos: '' });
            setAgregando(false);
          }}
        >
          <div className="pb-campos-fila pb-campos-fila--3">
            <Campo
              etiqueta="Carné"
              autoFocus
              placeholder="2026-1007"
              value={datos.identificadorInstitucional}
              onChange={(e) => setDatos({ ...datos, identificadorInstitucional: e.target.value })}
            />
            <Campo
              etiqueta="Nombres"
              value={datos.nombres}
              onChange={(e) => setDatos({ ...datos, nombres: e.target.value })}
            />
            <Campo
              etiqueta="Apellidos"
              value={datos.apellidos}
              onChange={(e) => setDatos({ ...datos, apellidos: e.target.value })}
            />
          </div>
          <div className="pb-acciones pb-acciones--fin">
            <button
              className="pb-boton pb-boton--suave"
              type="button"
              onClick={() => setAgregando(false)}
            >
              Cancelar
            </button>
            <button className="pb-boton" type="submit" disabled={!completo}>
              Agregar
            </button>
          </div>
        </form>
      )}

      <div className="pb-herramientas">
        <input
          className="pb-entrada pb-buscar"
          type="search"
          placeholder="Buscar por nombre o carné"
          aria-label="Buscar alumnos"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <Segmentado
          etiqueta="Filtrar alumnos"
          valor={filtro}
          alCambiar={setFiltro}
          opciones={FILTROS.map((f) => ({
            valor: f.valor,
            texto: `${f.texto} ${alumnos.filter(f.cumple).length}`,
          }))}
        />
      </div>

      {visibles.length === 0 ? (
        <p className="pb-vacio">
          {texto ? `Nadie coincide con «${busqueda.trim()}».` : 'Nadie en este grupo.'}
        </p>
      ) : (
        <ul className="pb-alumnos">
          {visibles.map((a) => {
            const e = estadoAlumno(a);
            return (
              <li key={a.id} data-habilitado={a.habilitado}>
                <button type="button" className="pb-alumno" onClick={() => alAbrir(a.id)}>
                  <span className="pb-avatar" aria-hidden="true">
                    {a.nombres.slice(0, 1)}
                  </span>
                  <span className="pb-fila-texto">
                    <strong>
                      {a.nombres} {a.apellidos}
                    </strong>
                    <span className="pb-tenue">
                      {a.identificadorInstitucional} · {e.texto}
                    </span>
                    {e.avance !== null && (
                      <span className="pb-barra pb-barra--fina" aria-hidden="true">
                        <span style={{ width: `${e.avance * 100}%` }} />
                      </span>
                    )}
                  </span>
                </button>
                <Interruptor
                  activo={a.habilitado}
                  etiqueta={`${a.nombres} puede hacer la batería`}
                  alCambiar={() => admin.alternarAcceso(a.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Hoja>
  );
}

function DetalleAlumno({
  alumno,
  admin,
  avisar,
  alVerResultados,
  alQuitar,
}: {
  alumno: AlumnoAdmin;
  admin: Admin;
  avisar: (texto: string, deshacible?: boolean) => void;
  alVerResultados: () => void;
  alQuitar: () => void;
}) {
  const e = estadoAlumno(alumno);
  const ev = alumno.evaluacion;
  const estadoDe = (i: number) =>
    !ev
      ? 'Pendiente'
      : i < ev.cerradas
        ? 'Terminada'
        : i === ev.cerradas && ev.estado === 'EN_CURSO'
          ? 'En curso'
          : 'Pendiente';

  return (
    <Hoja
      pie={
        <>
          <button className="pb-enlace pb-enlace--peligro" type="button" onClick={alQuitar}>
            Quitar alumno
          </button>
          <div className="pb-acciones">
            {(!ev || ev.estado === 'FINALIZADA' || !admin.resultadoDe) && (
              <button
                className="pb-boton pb-boton--suave"
                type="button"
                onClick={() => {
                  void Promise.resolve(admin.reiniciarEvaluacion(alumno.id)).then(() =>
                    avisar(
                      ev && !admin.resultadoDe
                        ? `Evaluación de ${alumno.nombres} reiniciada`
                        : `Nueva evaluación asignada a ${alumno.nombres}`,
                      Boolean(ev) && !admin.resultadoDe,
                    ),
                  );
                }}
              >
                {ev && !admin.resultadoDe ? 'Reiniciar' : 'Asignar evaluación'}
              </button>
            )}
            {ev?.estado === 'FINALIZADA' && (
              <button className="pb-boton" type="button" onClick={alVerResultados}>
                Ver resultados
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="pb-alumno-cabeza">
        <span className="pb-avatar pb-avatar--grande" aria-hidden="true">
          {alumno.nombres.slice(0, 1)}
        </span>
        <div>
          <h1 className="pb-titulo">
            {alumno.nombres} {alumno.apellidos}
          </h1>
          <p className="pb-sub">
            {alumno.identificadorInstitucional} · periodo {alumno.periodo} · {e.texto}
          </p>
        </div>
      </div>
      <div className="pb-ajuste">
        <span>
          <strong>Puede hacer la batería</strong>
          <span className="pb-tenue">
            {alumno.habilitado ? 'Verá BFA al entrar.' : 'No podrá iniciarla.'}
          </span>
        </span>
        <Interruptor
          activo={alumno.habilitado}
          etiqueta="Puede hacer la batería"
          alCambiar={() => admin.alternarAcceso(alumno.id)}
        />
      </div>
      <h2 className="pb-seccion">Avance</h2>
      <ol className="pb-avance-lista">
        {(admin.estado.subpruebasBfa ?? NOMBRES_DEMO).map((s, i) => {
          const estado = estadoDe(i);
          return (
            <li key={s.codigo} data-estado={estado}>
              <span className="pb-punto" aria-hidden="true">
                {estado === 'Terminada' ? '✓' : ''}
              </span>
              <span>{s.nombre}</span>
              <span className="pb-tenue">{estado}</span>
            </li>
          );
        })}
      </ol>
    </Hoja>
  );
}

/** Perfil real (E9) de un alumno, cargado desde la API. */
function ResultadoAlumno({
  cargar,
  alVolver,
  nombre,
}: {
  cargar: () => Promise<import('../../resultados/tipos').ResultadoResponse>;
  alVolver: () => void;
  nombre: string;
}) {
  const [resultado, setResultado] = useState<
    import('../../resultados/tipos').ResultadoResponse | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    cargar().then(setResultado, (e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (error || !resultado)
    return (
      <Hoja angosta>
        <p className="pb-sub pb-centrado">{error ?? 'Cargando resultados…'}</p>
      </Hoja>
    );
  return <Perfil resultado={resultado} alVolver={alVolver} textoVolver={`Volver a ${nombre}`} />;
}
