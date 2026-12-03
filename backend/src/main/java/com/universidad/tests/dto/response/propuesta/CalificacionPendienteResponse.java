package com.universidad.tests.dto.response.propuesta;

import java.time.OffsetDateTime;

/** Propuesta BFA: evaluación BFA finalizada en el alcance del profesional. */
public record CalificacionPendienteResponse(
        long evaluacionId,
        long sujetoId,
        String sujeto,
        OffsetDateTime fechaFin,
        String estadoResultado,
        Integer revision,
        int palabrasPendientes) {}
