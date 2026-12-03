import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { InicioSesionRequest, Sesion } from '../../acceso/tipos';
import type { ResultadoResponse } from '../../resultados/tipos';
import type {
  InstruccionesResponse,
  PalabraRegistrada,
  Pregunta,
  PreguntasSubpruebaResponse,
  SubpruebaConfig,
  SubpruebaEstado,
} from '../api/tipos';
import { PAUSA_ANTES_DE, presentacionDe } from '../familias';
import { AREAS, COMPUESTOS, nombreFactor } from '../perfil/catalogo';
import {
  percentilVisible,
  textoPercentil,
  textoPuntuacionDirecta,
} from '../perfil/presentacionPerfil';
import type { BorradorRevision, DecisionPalabra } from '../revision/tipos';
import { formatoTiempo } from '../vistas/formato';

// Pantallas de la propuesta. Son presentacionales: reciben el DTO de DOC-05 y avisan con
// callbacks. No llaman a la API ni calculan nada. El reloj solo se mueve para que la demo
// se sienta real; en el flujo de verdad lo manda el servidor (E4/E6).

const reloj = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Cuenta atrás de un segundo; avisa una vez al llegar a cero. */
function useCuentaAtras(inicial: number, alTerminar?: () => void) {
  const [segundos, setSegundos] = useState(inicial);
  useEffect(() => {
    if (segundos <= 0) {
      alTerminar?.();
      return;
    }
    const t = setTimeout(() => setSegundos((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segundos]);
  return segundos;
}

/* ---------- Piezas comunes ---------- */

export function Hoja({
  arriba,
  children,
  pie,
  angosta,
}: {
  arriba?: ReactNode;
  children: ReactNode;
  pie?: ReactNode;
  angosta?: boolean;
}) {
  return (
    <section className={`pb-hoja${angosta ? ' pb-hoja--angosta' : ''}`}>
      {arriba && <header className="pb-hoja-arriba">{arriba}</header>}
      <div className="pb-hoja-cuerpo">{children}</div>
      {pie && <footer className="pb-hoja-pie">{pie}</footer>}
    </section>
  );
}

function Reloj({ segundos }: { segundos: number }) {
  return (
    <time
      className={`pb-reloj${segundos <= 30 ? ' pb-reloj--fin' : ''}`}
      dateTime={`PT${segundos}S`}
      aria-label={`Quedan ${reloj(segundos)}`}
    >
      {reloj(segundos)}
    </time>
  );
}

export function Marca({ grande }: { grande?: boolean }) {
  return (
    <span className={`pb-marca${grande ? ' pb-marca--grande' : ''}`} aria-hidden="true">
      BFA
    </span>
  );
}

function Opciones({
  layout,
  opciones,
  elegida,
  alElegir,
  render,
}: {
  layout: string;
  opciones: { letra: string; texto: string; recursoUrl?: string | null }[];
  elegida: string | null;
  alElegir: (letra: string) => void;
  render?: (texto: string) => ReactNode;
}) {
  return (
    <div className={`pb-opciones pb-opciones--${layout}`} role="radiogroup">
      {opciones.map((o) => (
        <button
          key={o.letra}
          type="button"
          role="radio"
          aria-checked={elegida === o.letra}
          className="pb-opcion"
          onClick={() => alElegir(o.letra)}
        >
          <span className="pb-letra">{o.letra}</span>
          {o.recursoUrl ? (
            <img src={o.recursoUrl} alt={`Figura ${o.letra}`} />
          ) : (
            <span>{render?.(o.texto) ?? o.texto}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ---------- Acceso ---------- */

/** E14: inicio de sesión. `iniciar` tiene la misma firma que el cliente de acceso. */
export function Login({
  iniciar,
  alEntrar,
  pista,
}: {
  iniciar: (s: InicioSesionRequest) => Promise<Sesion>;
  alEntrar: (s: Sesion) => void;
  pista?: string;
}) {
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (cargando) return;
    setCargando(true);
    setError(false);
    try {
      alEntrar(await iniciar({ correo, contrasena }));
    } catch {
      setError(true);
      setCargando(false);
    }
  };

  return (
    <div className="pb-login">
      <Marca grande />
      <h1 className="pb-titulo">Inicia sesión</h1>
      <p className="pb-sub">Batería Factorial de Aptitudes</p>
      <form className="pb-form" onSubmit={(e) => void enviar(e)} noValidate>
        <div className="pb-campos">
          <label>
            <span className="visually-hidden">Usuario</span>
            <input
              className="pb-entrada"
              placeholder="Usuario"
              autoComplete="username"
              autoCapitalize="none"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
          </label>
          <label>
            <span className="visually-hidden">Contraseña</span>
            <input
              className="pb-entrada"
              type="password"
              placeholder="Contraseña"
              autoComplete="current-password"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
            />
          </label>
        </div>
        <p className="pb-error" role="alert">
          {error && 'Usuario o contraseña incorrectos. Intenta de nuevo.'}
        </p>
        <button
          className="pb-boton pb-boton--ancho"
          type="submit"
          disabled={cargando || !correo || !contrasena}
        >
          {cargando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      {pista && <p className="pb-pista">{pista}</p>}
    </div>
  );
}

/** Después de entrar: qué vas a hacer hoy. Cada tarjeta es un rol activo distinto. */
export function Inicio({
  sesion,
  subpruebas,
  alAplicar,
  alRevisar,
}: {
  sesion: Sesion;
  subpruebas: SubpruebaConfig[];
  alAplicar: () => void;
  alRevisar: () => void;
}) {
  const minutos = Math.round(
    subpruebas.reduce((s, x) => s + (x.tiempoLimiteSegundos ?? 0), 0) / 60,
  );
  return (
    <div className="pb-inicio">
      <p className="pb-etiqueta">Hola, {sesion.correo}</p>
      <h1 className="pb-titulo pb-titulo--grande">¿Qué vas a hacer hoy?</h1>
      <div className="pb-tarjetas">
        <button type="button" className="pb-tarjeta" onClick={alAplicar}>
          <span className="pb-tarjeta-icono" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="M4 20h4L19 9l-4-4L4 16v4z" />
            </svg>
          </span>
          <span className="pb-tarjeta-titulo">Responder la batería</span>
          <span className="pb-tarjeta-texto">
            {subpruebas.length} subpruebas · ≈ {minutos} min
          </span>
          <span className="pb-tarjeta-rol">Persona evaluada</span>
        </button>
        <button type="button" className="pb-tarjeta" onClick={alRevisar}>
          <span className="pb-tarjeta-icono" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="M5 20V12M12 20V5M19 20v-9" />
            </svg>
          </span>
          <span className="pb-tarjeta-titulo">Revisar y ver resultados</span>
          <span className="pb-tarjeta-texto">Fluidez Verbal y perfil</span>
          <span className="pb-tarjeta-rol">Profesional</span>
        </button>
      </div>
    </div>
  );
}

/* ---------- Persona evaluada ---------- */

/** E2: orden y tiempos que manda el backend; «Comenzar» crea la evaluación (E3). */
export function Portada({
  nombre,
  subpruebas,
  alComenzar,
}: {
  nombre: string;
  subpruebas: SubpruebaConfig[];
  alComenzar: () => void;
}) {
  const total = subpruebas.reduce((s, x) => s + (x.tiempoLimiteSegundos ?? 0), 0);
  return (
    <Hoja
      pie={
        <>
          <span className="pb-nota">El reloj empieza en cada subprueba, después de leer.</span>
          <button className="pb-boton" type="button" onClick={alComenzar}>
            Comenzar
          </button>
        </>
      }
    >
      <p className="pb-etiqueta">{nombre}</p>
      <h1 className="pb-titulo">Pruebas cortas, una tras otra.</h1>
      <p className="pb-sub">
        {subpruebas.length} subpruebas · ≈ {Math.round(total / 60)} min en total
      </p>
      <ol className="pb-orden">
        {subpruebas.map((s, i) => (
          <li key={s.codigo}>
            <span className="pb-orden-n">{i + 1}</span>
            <span>{s.nombre}</span>
            <span className="pb-tenue">{formatoTiempo(s.tiempoLimiteSegundos)}</span>
          </li>
        ))}
      </ol>
    </Hoja>
  );
}

/** E24: instrucciones y práctica. No consume tiempo oficial; «Empezar» llama a E5. */
export function Instrucciones({
  datos,
  subprueba,
  alEmpezar,
}: {
  datos: InstruccionesResponse;
  subprueba: SubpruebaConfig;
  alEmpezar: () => void;
}) {
  const [elegida, setElegida] = useState<string | null>(null);
  const ejemplo = datos.ejemplos[0];
  const p = presentacionDe(datos.codigo);
  return (
    <Hoja
      pie={
        <>
          <span className="pb-nota">
            Tendrás {formatoTiempo(subprueba.tiempoLimiteSegundos)} min
          </span>
          <button className="pb-boton" type="button" onClick={alEmpezar}>
            Empezar
          </button>
        </>
      }
    >
      <p className="pb-etiqueta">{subprueba.nombre}</p>
      <h1 className="pb-titulo">{datos.instrucciones}</h1>
      <p className="pb-provisional">Texto provisional</p>
      {ejemplo && (
        <div className="pb-practica">
          <p className="pb-etiqueta">Prueba con este ejemplo. No cuenta.</p>
          <div className={`pb-enunciado pb-enunciado--display${p.numeric ? ' pb-num' : ''}`}>
            {p.renderEnunciado?.(ejemplo.enunciado) ?? ejemplo.enunciado}
          </div>
          <Opciones
            layout={p.optionsLayout === 'binary' ? 'binary' : 'compact'}
            opciones={ejemplo.opciones}
            elegida={elegida}
            alElegir={setElegida}
            render={p.renderOpcion}
          />
          {elegida && <p className="pb-retro">{ejemplo.retroalimentacion}</p>}
        </div>
      )}
    </Hoja>
  );
}

/**
 * Una pregunta tal como la ve la persona: la familia (familias.ts) decide cómo se dibuja.
 * La usan el flujo y la vista previa del panel de administración.
 */
export function VistaPregunta({
  codigo,
  pregunta,
  elegida,
  alElegir,
}: {
  codigo: string;
  pregunta: Pick<Pregunta, 'enunciado' | 'recursoUrl' | 'opciones'>;
  elegida: string | null;
  alElegir: (letra: string) => void;
}) {
  const p = presentacionDe(codigo);
  return (
    <>
      {pregunta.recursoUrl && (
        <img className="pb-modelo" src={pregunta.recursoUrl} alt="Figura modelo" />
      )}
      <div className={`pb-enunciado pb-enunciado--${p.promptVariant}${p.numeric ? ' pb-num' : ''}`}>
        {p.promptVariant === 'hidden' ? (
          <p className="pb-sub pb-centrado">{pregunta.enunciado}</p>
        ) : (
          (p.renderEnunciado?.(pregunta.enunciado) ?? pregunta.enunciado)
        )}
      </div>
      <Opciones
        layout={p.optionsLayout}
        opciones={pregunta.opciones}
        elegida={elegida}
        alElegir={alElegir}
        render={p.renderOpcion}
      />
    </>
  );
}

/**
 * E6/E7: las preguntas de una subprueba, una a la vez. La familia decide cómo se dibujan
 * (familias.ts). Tras la última no hay cierre anticipado: se espera el cierre oficial.
 */
export function Subprueba({
  datos,
  nombre,
  alTerminar,
  alResponder,
}: {
  datos: PreguntasSubpruebaResponse;
  nombre: string;
  alTerminar: (porTiempo: boolean) => void;
  /** E7: guarda cada respuesta en el servidor (modo API). */
  alResponder?: (preguntaId: number, opcion: string) => Promise<unknown>;
}) {
  const p = presentacionDe(datos.codigo);
  const [i, setI] = useState(0);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});
  const [guardando, setGuardando] = useState(false);
  const segundos = useCuentaAtras(datos.segundosRestantes, () => alTerminar(true));
  const pregunta = datos.preguntas[i];
  const total = datos.preguntas.length;
  const ultima = i === total - 1;

  const elegir = (letra: string) => {
    setRespuestas({ ...respuestas, [pregunta.id]: letra });
    setGuardando(true);
    if (alResponder) void alResponder(pregunta.id, letra).finally(() => setGuardando(false));
    else setTimeout(() => setGuardando(false), 500);
  };

  return (
    <Hoja
      arriba={
        <>
          <span className="pb-tenue">{nombre}</span>
          <Reloj segundos={segundos} />
        </>
      }
      pie={
        <>
          <span className="pb-nota" aria-live="polite">
            {guardando ? 'Guardando…' : respuestas[pregunta.id] ? '✓ Guardada' : ''}
          </span>
          <div className="pb-acciones">
            {p.volverAtras && i > 0 && (
              <button
                className="pb-boton pb-boton--suave"
                type="button"
                onClick={() => setI(i - 1)}
              >
                Anterior
              </button>
            )}
            <button
              className="pb-boton"
              type="button"
              onClick={() => (ultima ? alTerminar(false) : setI(i + 1))}
            >
              {ultima ? 'Listo' : 'Siguiente'}
            </button>
          </div>
        </>
      }
    >
      <p className="pb-etiqueta">
        Pregunta {pregunta.numero} de {total}
      </p>
      <div className="pb-progreso" aria-hidden="true">
        <span style={{ width: `${((i + 1) / total) * 100}%` }} />
      </div>
      <div className="pb-entra" key={pregunta.id}>
        <VistaPregunta
          codigo={datos.codigo}
          pregunta={pregunta}
          elegida={respuestas[pregunta.id] ?? pregunta.respuestaActual}
          alElegir={elegir}
        />
      </div>
    </Hoja>
  );
}

/** FV: letra fija, una palabra por línea, Enter pasa a la siguiente (BFA-FE-07). */
export function FluidezVerbal({
  letra,
  maximo,
  palabrasIniciales,
  segundosIniciales,
  alTerminar,
  alCambiar,
}: {
  letra: string;
  maximo: number;
  palabrasIniciales: PalabraRegistrada[];
  segundosIniciales: number;
  alTerminar: (porTiempo: boolean) => void;
  /** E7 de FV: guarda la lista completa en el servidor (modo API). */
  alCambiar?: (palabras: PalabraRegistrada[]) => void;
}) {
  const [palabras, setPalabrasLocal] = useState(palabrasIniciales);
  const setPalabras = (
    nuevas: PalabraRegistrada[] | ((ps: PalabraRegistrada[]) => PalabraRegistrada[]),
  ) =>
    setPalabrasLocal((ps) => {
      const lista = typeof nuevas === 'function' ? nuevas(ps) : nuevas;
      alCambiar?.(lista);
      return lista;
    });
  const [texto, setTexto] = useState('');
  const segundos = useCuentaAtras(segundosIniciales, () => alTerminar(true));
  const agregar = () => {
    const limpio = texto.trim();
    if (!limpio || palabras.length >= maximo) return;
    setPalabras([...palabras, { ordenEntrada: palabras.length + 1, texto: limpio }]);
    setTexto('');
  };
  return (
    <Hoja
      arriba={
        <>
          <span className="pb-tenue">Fluidez Verbal</span>
          <Reloj segundos={segundos} />
        </>
      }
      pie={
        <>
          <span className="pb-nota" aria-live="polite">
            {palabras.length} de {maximo}
            {palabras.length > 0 && ' · todas guardadas'}
          </span>
          <button className="pb-boton" type="button" onClick={() => alTerminar(false)}>
            Listo
          </button>
        </>
      }
    >
      <div className="pb-fv-cabeza">
        <span className="pb-fv-letra" translate="no">
          {letra}
        </span>
        <div>
          <h1 className="pb-titulo">Palabras con {letra}.</h1>
          <p className="pb-sub">Escribe una y pulsa Enter. Todas las que puedas.</p>
        </div>
      </div>
      <input
        className="pb-entrada pb-entrada--grande"
        value={texto}
        lang="es"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        placeholder={`${letra.toLowerCase()}…`}
        aria-label="Nueva palabra"
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && agregar()}
      />
      {palabras.length > 0 && (
        <ol className="pb-palabras" translate="no">
          {palabras.map((p) => (
            <li key={p.ordenEntrada} className="pb-entra">
              <span className="pb-tenue">{p.ordenEntrada}</span>
              {p.texto}
              <button
                type="button"
                aria-label={`Quitar ${p.texto}`}
                onClick={() => setPalabras((ps) => ps.filter((x) => x !== p))}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
      )}
    </Hoja>
  );
}

/** Tras la última pregunta: se espera el cierre oficial (E4). En la demo dura unos segundos. */
export function EsperaCierre({
  nombre,
  alCerrar,
  alRevisar,
}: {
  nombre: string;
  alCerrar: () => void;
  alRevisar: () => void;
}) {
  const segundos = useCuentaAtras(5, alCerrar);
  return (
    <Hoja
      angosta
      pie={
        <>
          <span className="pb-nota">Se cierra en {segundos} s (demo)</span>
          <button className="pb-boton pb-boton--suave" type="button" onClick={alRevisar}>
            Revisar respuestas
          </button>
        </>
      }
    >
      <div className="pb-centro">
        <span className="pb-anillo" aria-hidden="true" />
        <h1 className="pb-titulo">Respondiste todo.</h1>
        <p className="pb-sub">
          {nombre} se cierra cuando se acabe el tiempo. Mientras, puedes revisar.
        </p>
      </div>
    </Hoja>
  );
}

/** Entre subpruebas: dónde vas y qué sigue (estados de E4). */
export function Transicion({
  estados,
  nombres,
  porTiempo,
  alContinuar,
}: {
  estados: SubpruebaEstado[];
  nombres: Record<string, string>;
  porTiempo: boolean;
  alContinuar: () => void;
}) {
  const cerradas = estados.filter((s) => s.estado === 'CERRADA').length;
  const siguiente = estados.find((s) => s.estado !== 'CERRADA');
  const pausa = siguiente?.codigo === PAUSA_ANTES_DE;
  return (
    <Hoja
      angosta
      pie={
        <>
          <span className="pb-nota">El reloj no corre aquí.</span>
          <button className="pb-boton" type="button" onClick={alContinuar}>
            Continuar
          </button>
        </>
      }
    >
      <p className="pb-etiqueta">
        {porTiempo ? 'Se acabó el tiempo' : 'Listo'} · {cerradas} de {estados.length}
      </p>
      <h1 className="pb-titulo">Sigue {siguiente ? nombres[siguiente.codigo] : 'el cierre'}.</h1>
      {pausa && <p className="pb-sub">Si quieres, toma una pausa de 5 a 10 minutos antes.</p>}
    </Hoja>
  );
}

/** E8: la evaluación terminó. La persona evaluada no ve resultados. */
export function Cierre({ alSalir }: { alSalir: () => void }) {
  return (
    <Hoja angosta>
      <div className="pb-centro">
        <svg className="pb-check" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="30" />
          <path d="M20 33l8 8 16-17" />
        </svg>
        <h1 className="pb-titulo">Terminaste.</h1>
        <p className="pb-sub">Tus respuestas quedaron guardadas. Gracias por tu tiempo.</p>
        <button className="pb-boton pb-boton--suave pb-espacio" type="button" onClick={alSalir}>
          Volver al inicio
        </button>
      </div>
    </Hoja>
  );
}

/* ---------- Profesional ---------- */

const DECISIONES: { valor: DecisionPalabra; texto: string }[] = [
  { valor: 'VALIDA', texto: 'Válida' },
  { valor: 'INVALIDA', texto: 'No válida' },
  { valor: 'PENDIENTE', texto: 'Pendiente' },
];

/** BFA-FE-09: revisión de FV (E10), recálculo (E11) y publicación (E12). */
export function Revision({
  borrador,
  alPublicar,
  alDecidir,
}: {
  borrador: BorradorRevision;
  /** Recalcula (E11) y publica (E12); en modo API puede fallar con un mensaje. */
  alPublicar: () => void | Promise<void>;
  /** E10: guarda cada decisión en el servidor (modo API). */
  alDecidir?: (respuestaId: number, decision: DecisionPalabra) => Promise<unknown>;
}) {
  const [palabras, setPalabras] = useState(borrador.palabras);
  const [publicando, setPublicando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendientes = palabras.filter((p) => p.decision === 'PENDIENTE').length;
  const validas = palabras.filter((p) => p.decision === 'VALIDA').length;
  const publicar = () => {
    setPublicando(true);
    setError(null);
    if (!alDecidir) {
      setTimeout(alPublicar, 700);
      return;
    }
    Promise.resolve(alPublicar()).catch((e: Error) => {
      setError(e.message);
      setPublicando(false);
    });
  };
  return (
    <Hoja
      pie={
        <>
          <span className="pb-nota">
            {error ?? (pendientes ? `Faltan ${pendientes} por revisar` : 'Todo revisado')}
          </span>
          <button
            className="pb-boton"
            type="button"
            disabled={pendientes > 0 || publicando}
            onClick={publicar}
          >
            {publicando ? 'Publicando…' : 'Recalcular y publicar'}
          </button>
        </>
      }
    >
      <p className="pb-etiqueta">Fluidez Verbal · revisión {borrador.revision ?? '—'}</p>
      <h1 className="pb-titulo">
        {validas} {validas === 1 ? 'palabra válida' : 'palabras válidas'}.
      </h1>
      <p className="pb-sub">Decide cada una. El texto queda como lo escribió la persona.</p>
      <ul className="pb-lista">
        {palabras.map((p) => (
          <li key={p.respuestaId}>
            <span className="pb-tenue pb-num">{p.ordenEntrada}</span>
            <span className="pb-palabra" translate="no">
              {p.texto}
            </span>
            <div className="pb-segmentos" role="radiogroup" aria-label={`Decisión para ${p.texto}`}>
              {DECISIONES.map((d) => (
                <button
                  key={d.valor}
                  type="button"
                  role="radio"
                  aria-checked={p.decision === d.valor}
                  onClick={() => {
                    setPalabras((ps) =>
                      ps.map((x) =>
                        x.respuestaId === p.respuestaId ? { ...x, decision: d.valor } : x,
                      ),
                    );
                    alDecidir?.(p.respuestaId, d.valor).catch((e: Error) => setError(e.message));
                  }}
                >
                  {d.texto}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Hoja>
  );
}

/** UI-05: perfil de E9. Solo presenta; nunca calcula percentiles ni compuestos. */
export function Perfil({
  resultado,
  alVolver,
  alRevisar,
  textoVolver = 'Volver al inicio',
}: {
  resultado: ResultadoResponse;
  alVolver: () => void;
  alRevisar?: () => void;
  textoVolver?: string;
}) {
  const porCodigo = new Map(resultado.factores.map((f) => [f.codigo, f]));
  const fila = (codigo: string, total?: boolean) => {
    const f = porCodigo.get(codigo);
    const pc = f ? percentilVisible(f) : null;
    return (
      <li key={codigo} className={total ? 'pb-total' : undefined}>
        <span>{nombreFactor(codigo)}</span>
        <span className="pb-num pb-tenue">{f ? textoPuntuacionDirecta(f) : '—'}</span>
        <span className="pb-barra" aria-hidden="true">
          {pc !== null && <span style={{ width: `${pc}%` }} />}
        </span>
        <span className="pb-num">{f ? textoPercentil(f) : '—'}</span>
      </li>
    );
  };
  const pendiente = resultado.estadoResultado !== 'DISPONIBLE';
  return (
    <Hoja
      pie={
        <>
          <span className="pb-nota">Pc es percentil, no porcentaje de aciertos.</span>
          {pendiente && alRevisar ? (
            <button className="pb-boton" type="button" onClick={alRevisar}>
              Revisar Fluidez Verbal
            </button>
          ) : (
            <button className="pb-boton pb-boton--suave" type="button" onClick={alVolver}>
              {textoVolver}
            </button>
          )}
        </>
      }
    >
      <p className="pb-etiqueta">
        Perfil BFA · {pendiente ? 'pendiente de validar' : `revisión ${resultado.revision}`}
      </p>
      <h1 className="pb-titulo">{pendiente ? 'Casi listo.' : 'Resultados publicados.'}</h1>
      {pendiente && <p className="pb-sub">Falta revisar Fluidez Verbal para cerrar el perfil.</p>}
      {AREAS.map((a) => (
        <section key={a.area} className="pb-area">
          <h2>{a.titulo}</h2>
          <ul className="pb-factores">{a.factores.map((f) => fila(f.codigo, f.esTotal))}</ul>
        </section>
      ))}
      <section className="pb-area">
        <h2>Compuestos</h2>
        <ul className="pb-factores">{COMPUESTOS.map((c) => fila(c.codigo))}</ul>
      </section>
    </Hoja>
  );
}
