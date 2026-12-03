package com.universidad.tests.dto.response.propuesta;

import java.time.OffsetDateTime;

/** E10 (DOC-05). */
public record RevisionPalabraResponse(
        long idRevisionPalabra,
        long calificacionId,
        long respuestaId,
        String decision,
        String origenDecision,
        OffsetDateTime fechaDecision) {}
