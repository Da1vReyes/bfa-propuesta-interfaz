// Datos de EJEMPLO para la propuesta de interfaz de BFA. Ninguno es un reactivo, una persona ni
// un resultado real: solo dan forma a las pantallas. Cada constante usa el mismo DTO que el
// backend devuelve (DOC-05), así que conectar una pantalla es pasarle la respuesta de la API.
import type { InicioSesionRequest, Rol, Sesion } from '../../acceso/tipos';
import type { ResultadoFactor, ResultadoResponse } from '../../resultados/tipos';
import type {
  InstruccionesResponse,
  PalabraRegistrada,
  PreguntasSubpruebaResponse,
  TestDetalle,
} from '../api/tipos';
import { RUTA_ESPACIAL } from '../espacial/material';
import type { BorradorRevision, DecisionPalabra } from '../revision/tipos';

/* ---------- Acceso (E14) ---------- */

/** Cuentas de la demo. Solo existen en el navegador; no hay backend. */
export const CUENTAS_DEMO: { usuario: string; contrasena: string; rol: Rol }[] = [
  { usuario: 'user', contrasena: 'user', rol: 'PSICOLOGO' },
  { usuario: 'admin', contrasena: 'admin', rol: 'COORDINADOR' },
];

/** Igual que E14: recibe usuario y contraseña y devuelve la sesión, o falla. */
export async function iniciarSesionDemo(solicitud: InicioSesionRequest): Promise<Sesion> {
  await new Promise((r) => setTimeout(r, 600));
  const cuenta = CUENTAS_DEMO.find(
    (c) => c.usuario === solicitud.correo.trim() && c.contrasena === solicitud.contrasena,
  );
  if (!cuenta) throw new Error('CREDENCIALES_INVALIDAS');
  return {
    token: 'demo',
    expiraEn: '',
    rolActivo: cuenta.rol,
    permisos: [],
    correo: cuenta.usuario,
  };
}

/* ---------- Batería (E2) ---------- */

/** Códigos, orden y tiempos del Documento BFA §2 (los mismos de la API simulada). */
export const TEST_EJEMPLO: TestDetalle = {
  id: 1,
  codigo: 'BFA',
  nombre: 'Batería Factorial de Aptitudes',
  versionFormularioId: 1,
  subpruebas: (
    [
      ['VOC1', 'Vocabulario - Forma A', 'Verbal', 300, 5],
      ['VOC2', 'Vocabulario - Forma B', 'Verbal', 360, 5],
      ['S1', 'Espacial - Figuras Idénticas', 'Espacial', 180, 4],
      ['S2', 'Espacial - Desplazamiento', 'Espacial', 300, 4],
      ['S1b', 'Espacial - Ladrillos-Cubos', 'Espacial', 210, 5],
      ['R1', 'Razonamiento - Forma A', 'Razonamiento', 600, 4],
      ['R2', 'Razonamiento - Forma B', 'Razonamiento', 720, 4],
      ['CV', 'Comprensión Verbal', 'Verbal', 900, 3],
      ['N1-A', 'Numérico - Sumas', 'Numérico', 240, 2],
      ['N1-B', 'Numérico - Multiplicaciones', 'Numérico', 240, 2],
      ['N2-A', 'Numérico - Operaciones', 'Numérico', 360, 4],
      ['N2-B', 'Numérico - Problemas', 'Numérico', 600, 4],
      ['FV', 'Fluidez Verbal', 'Verbal', 300, null],
    ] as const
  ).map(([codigo, nombre, factor, tiempo, opciones], i) => ({
    codigo,
    nombre,
    orden: i + 1,
    factor,
    tiempoLimiteSegundos: tiempo,
    tipoRespuesta: codigo === 'FV' ? 'TEXTO_LIBRE' : 'SELECCION',
    opciones,
    numeroPreguntas: codigo === 'FV' ? 0 : 2,
    maximoEntradas: codigo === 'FV' ? 75 : null,
    tienePractica: codigo === 'R1' || codigo === 'N1-A',
  })),
};

/** La demo aplica 8 de las 13 subpruebas (aplicación parcial, como permite E3). */
export const SUBPRUEBAS_DEMO = ['VOC1', 'S1', 'R1', 'R2', 'CV', 'N1-A', 'N2-A', 'FV'];

/* ---------- Instrucciones y práctica (E24) ---------- */

// Texto provisional. Las consignas oficiales salen del material aprobado de la UAM.
const CONSIGNAS: Record<string, string> = {
  VOC1: 'Verás una palabra en mayúsculas. Elige la que significa lo mismo.',
  S1: 'Verás una figura modelo. Elige la que es la misma figura, solo que girada.',
  R1: 'Cada serie sigue una regla. Descúbrela y elige el término que falta.',
  R2: 'Completa la relación: la segunda pareja se parece a la primera.',
  CV: 'Lee la frase con calma y elige lo que quiere decir.',
  'N1-A': 'Mira cada suma y di si el resultado es correcto o no. Ve rápido.',
  'N2-A': 'Resuelve la operación y elige el resultado.',
  FV: 'Escribe todas las palabras que puedas que empiecen con la letra que te toque.',
};

const ejemplosPractica: Record<string, InstruccionesResponse['ejemplos']> = {
  R1: [
    {
      numero: 1,
      enunciado: '1, 2, 3, 4, ___',
      opciones: ['5', '6', '7', '8'].map((texto, i) => ({ letra: 'ABCD'[i], texto })),
      retroalimentacion: 'Es la A: cada término suma uno al anterior.',
    },
  ],
  'N1-A': [
    {
      numero: 1,
      enunciado: '2 + 2 = 5',
      opciones: [
        { letra: 'A', texto: 'Correcta' },
        { letra: 'B', texto: 'Incorrecta' },
      ],
      retroalimentacion: 'Es la B: 2 + 2 es 4.',
    },
  ],
};

export const instruccionesDe = (codigo: string): InstruccionesResponse => ({
  codigo,
  instrucciones: CONSIGNAS[codigo] ?? 'Las instrucciones de esta subprueba se cargarán aquí.',
  ejemplos: ejemplosPractica[codigo] ?? [],
});

/* ---------- Preguntas (E6) ---------- */

const preguntas = (
  codigo: string,
  segundos: number,
  items: { enunciado: string; opciones: string[]; recursoUrl?: string; figuras?: string[] }[],
): PreguntasSubpruebaResponse => ({
  codigo,
  segundosRestantes: segundos,
  preguntas: items.map((item, n) => ({
    id: n + 1,
    numero: n + 1,
    enunciado: item.enunciado,
    recursoUrl: item.recursoUrl ?? null,
    opciones: item.opciones.map((texto, i) => ({
      letra: String.fromCharCode(65 + i),
      texto,
      recursoUrl: item.figuras?.[i] ?? null,
    })),
    respuestaActual: null,
  })),
});

const figuras = (kk: string, archivos: number[]) => ({
  enunciado: 'Elige la figura que es el modelo girado, sin darle vuelta.',
  opciones: archivos.map((_, i) => 'ABCD'[i]),
  recursoUrl: `${RUTA_ESPACIAL}${kk}-modelo.jpg`,
  figuras: archivos.map((n) => `${RUTA_ESPACIAL}${kk}-alternativa-${n}.jpg`),
});

/** Dos preguntas por subprueba. Palabras, series y operaciones ficticias, no del BFA. */
export const PREGUNTAS_EJEMPLO: Record<string, PreguntasSubpruebaResponse> = {
  VOC1: preguntas('VOC1', 300, [
    { enunciado: 'ALEGRE', opciones: ['Contento', 'Lento', 'Alto', 'Frío', 'Viejo'] },
    { enunciado: 'RÁPIDO', opciones: ['Pesado', 'Veloz', 'Callado', 'Oscuro', 'Lejano'] },
  ]),
  S1: preguntas('S1', 180, [figuras('01', [2, 1, 4, 5]), figuras('02', [4, 5, 1, 2])]),
  R1: preguntas('R1', 600, [
    { enunciado: '3, 6, 9, 12, ___', opciones: ['13', '14', '15', '16'] },
    { enunciado: '2, 4, 8, 16, ___', opciones: ['18', '24', '32', '64'] },
  ]),
  R2: preguntas('R2', 720, [
    {
      enunciado: 'Lápiz es a escribir como tijera es a ___',
      opciones: ['papel', 'cortar', 'metal', 'mano'],
    },
    { enunciado: 'frío : calor :: noche : ___', opciones: ['luna', 'día', 'sueño', 'tarde'] },
  ]),
  CV: preguntas('CV', 900, [
    {
      enunciado: 'Más vale llegar tarde que nunca.',
      opciones: [
        'Es mejor hacer algo con retraso que no hacerlo.',
        'Llegar tarde siempre está bien.',
        'Nunca hay que llegar tarde.',
      ],
    },
    {
      enunciado: 'No todo lo que brilla es oro.',
      opciones: [
        'El oro es lo único que brilla.',
        'Lo que parece valioso no siempre lo es.',
        'Las cosas brillantes son baratas.',
      ],
    },
  ]),
  'N1-A': preguntas('N1-A', 240, [
    { enunciado: '12 + 7 = 19', opciones: ['Correcta', 'Incorrecta'] },
    { enunciado: '25 + 8 = 32', opciones: ['Correcta', 'Incorrecta'] },
  ]),
  'N2-A': preguntas('N2-A', 360, [
    { enunciado: '24 ÷ 4 + 2', opciones: ['6', '8', '10', '12'] },
    { enunciado: '3 × 5 − 4', opciones: ['9', '11', '13', '19'] },
  ]),
};

/** Letra asignada en E5 y palabras que ya trae E6 al retomar (vacío al empezar). */
export const FV_EJEMPLO: {
  letraInicial: string;
  maximoEntradas: number;
  palabras: PalabraRegistrada[];
} = {
  letraInicial: 'M',
  maximoEntradas: 75,
  palabras: [],
};

/* ---------- Revisión de FV (E10–E12) ---------- */

export const REVISION_EJEMPLO: BorradorRevision = {
  calificacionId: 1,
  revision: 1,
  revisionVigente: null,
  palabras: (
    [
      ['mesa', 'VALIDA'],
      ['mano', 'VALIDA'],
      ['mar', 'PENDIENTE'],
      ['música', 'VALIDA'],
      ['mesas', 'INVALIDA'],
      ['mxyz', 'PENDIENTE'],
    ] as [string, DecisionPalabra][]
  ).map(([texto, decision], i) => ({
    respuestaId: i + 1,
    ordenEntrada: i + 1,
    texto,
    decision,
    motivo: decision === 'INVALIDA' ? 'Repetida en plural' : null,
  })),
};

/* ---------- Resultados (E9) ---------- */

const calculado = (codigo: string, directa: number, percentil: number): ResultadoFactor => ({
  codigo,
  puntuacionDirecta: directa,
  estadoCalculo: 'CALCULADO',
  percentil,
  idRango: 1,
  estadoNormativo: 'CONVERTIDO',
  motivo: null,
});

const FACTORES_BASE: ResultadoFactor[] = [
  calculado('VOC1', 14, 60),
  calculado('VOC2', 12, 55),
  calculado('VOCT', 26, 58),
  calculado('CV', 9, 45),
  {
    codigo: 'FV',
    puntuacionDirecta: null,
    estadoCalculo: 'PENDIENTE_VALIDACION',
    percentil: null,
    idRango: null,
    estadoNormativo: 'NO_APLICA',
    motivo: 'Falta revisar palabras',
  },
  calculado('S1', 11, 70),
  calculado('S2', 8, 40),
  calculado('ST', 19, 55),
  calculado('R1', 13, 75),
  calculado('R2', 10, 50),
  calculado('RT', 23, 65),
  calculado('N1', 30, 35),
  calculado('N2', 7, 30),
  calculado('NT', 37, 32),
];

const base: Omit<ResultadoResponse, 'estadoResultado' | 'factores' | 'revision'> = {
  evaluacionId: 0,
  resultadoId: 0,
  versionFormularioId: 1,
  calificacionId: 1,
  versionReglas: 'ejemplo',
  idClave: null,
  idBaremo: null,
};

/** E9 antes de revisar FV. Valores inventados. */
export const RESULTADO_EJEMPLO: ResultadoResponse = {
  ...base,
  estadoResultado: 'PENDIENTE_VALIDACION',
  revision: 1,
  factores: FACTORES_BASE,
};

/** E9 después de publicar la revisión: lo que devolvería el backend ya recalculado. */
export const RESULTADO_PUBLICADO: ResultadoResponse = {
  ...base,
  estadoResultado: 'DISPONIBLE',
  revision: 2,
  factores: [
    ...FACTORES_BASE.map((f) => (f.codigo === 'FV' ? calculado('FV', 4, 20) : f)),
    calculado('EIV', 48, 52),
    calculado('EIC', 79, 54),
    calculado('EIG', 127, 53),
    calculado('AE', 81, 57),
  ],
};
