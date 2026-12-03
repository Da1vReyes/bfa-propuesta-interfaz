package com.universidad.tests.application.service.propuesta;

import com.universidad.tests.domain.exception.ErrorNegocioException;
import com.universidad.tests.domain.exception.TipoErrorNegocio;

/** Atajos para los errores de negocio de la propuesta BFA. */
final class Errores {
    private Errores() {}

    static ErrorNegocioException noEncontrado(String codigo, String mensaje) {
        return new ErrorNegocioException(TipoErrorNegocio.NO_ENCONTRADO, codigo, mensaje);
    }

    static ErrorNegocioException conflicto(String codigo, String mensaje) {
        return new ErrorNegocioException(TipoErrorNegocio.CONFLICTO, codigo, mensaje);
    }

    static ErrorNegocioException regla(String codigo, String mensaje) {
        return new ErrorNegocioException(TipoErrorNegocio.REGLA_DE_NEGOCIO, codigo, mensaje);
    }

    static ErrorNegocioException invalida(String mensaje) {
        return new ErrorNegocioException(
                TipoErrorNegocio.SOLICITUD_INVALIDA, "SOLICITUD_INVALIDA", mensaje);
    }
}
