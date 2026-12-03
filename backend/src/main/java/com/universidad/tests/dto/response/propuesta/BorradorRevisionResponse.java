package com.universidad.tests.dto.response.propuesta;

import java.util.List;

/** Propuesta BFA: revisión candidata con las palabras de FV y su decisión (lo que necesita E10). */
public record BorradorRevisionResponse(
        Long calificacionId,
        Integer revision,
        String estadoRevision,
        Integer revisionVigente,
        String estadoResultado,
        List<Palabra> palabras) {

    public record Palabra(
            long respuestaId, int ordenEntrada, String texto, String decision, String motivo) {}
}
