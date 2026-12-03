package com.universidad.tests.dto.request.propuesta;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/** E12 (DOC-05): publicar una revisión validada como resultado vigente. */
public record PublicarRevisionRequest(
        @NotNull Long calificacionId,
        @NotBlank String motivo,
        Integer revisionVigenteEsperada,
        List<String> audiencia) {}
