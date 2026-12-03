import { describe, expect, it } from 'vitest';
import { faltantes, type TestAdmin } from './admin';
import { SUBPRUEBAS_DEMO, TEST_EJEMPLO, iniciarSesionDemo } from './datosEjemplo';

const test = (preguntas: { clave: string | null }[], opciones: number | null = 4): TestAdmin => ({
  id: 1,
  codigo: 'T',
  nombre: 'Test',
  version: { id: 1, numero: 1, estado: 'BORRADOR' },
  subpruebas: [
    {
      codigo: 'P1',
      nombre: 'Parte 1',
      tiempoLimiteSegundos: 60,
      opciones,
      instrucciones: '',
      preguntas: preguntas.map((p, i) => ({
        id: i + 1,
        numeroVisible: i + 1,
        ordenPresentacion: i + 1,
        enunciado: `Pregunta ${i + 1}`,
        recursoRef: null,
        opciones: [],
        clave: p.clave,
      })),
    },
  ],
});

describe('iniciarSesionDemo', () => {
  it('da el rol de profesional a user y el de coordinador a admin', async () => {
    expect((await iniciarSesionDemo({ correo: 'user', contrasena: 'user' })).rolActivo).toBe(
      'PSICOLOGO',
    );
    expect((await iniciarSesionDemo({ correo: 'admin', contrasena: 'admin' })).rolActivo).toBe(
      'COORDINADOR',
    );
  });

  it('rechaza una contraseña incorrecta', async () => {
    await expect(iniciarSesionDemo({ correo: 'user', contrasena: 'x' })).rejects.toThrow(
      'CREDENCIALES_INVALIDAS',
    );
  });
});

describe('faltantes', () => {
  it('pide preguntas cuando una subprueba de selección no tiene', () => {
    expect(faltantes(test([]))).toEqual([{ codigo: 'P1', texto: 'Parte 1: sin preguntas' }]);
  });

  it('cuenta las preguntas sin respuesta correcta', () => {
    expect(faltantes(test([{ clave: 'A' }, { clave: null }, { clave: null }]))[0].texto).toBe(
      'Parte 1: 2 sin respuesta correcta',
    );
  });

  it('no pide nada a la respuesta libre ni a una subprueba completa', () => {
    expect(faltantes(test([], null))).toEqual([]);
    expect(faltantes(test([{ clave: 'B' }]))).toEqual([]);
  });
});

describe('datos de ejemplo', () => {
  it('la demo aplica subpruebas que existen en la batería', () => {
    const codigos = TEST_EJEMPLO.subpruebas.map((s) => s.codigo);
    expect(SUBPRUEBAS_DEMO.every((c) => codigos.includes(c))).toBe(true);
  });
});
