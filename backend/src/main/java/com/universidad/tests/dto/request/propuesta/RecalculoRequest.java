package com.universidad.tests.dto.request.propuesta;

import jakarta.validation.constraints.NotBlank;

/** E11 (DOC-05). Los demás campos del contrato se aceptan pero la propuesta usa los insumos aprobados. */
public record RecalculoRequest(
        @NotBlank String motivo,
        String versionReglas,
        Long idClave,
        Long idBaremo,
        String idSolicitud) {}
