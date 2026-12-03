package com.universidad.tests.dto.request.propuesta;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/** E10 (DOC-05): decisión del Psicólogo sobre una palabra de Fluidez Verbal. */
public record RevisionPalabraRequest(
        @NotNull @Pattern(regexp = "VALIDA|INVALIDA|PENDIENTE") String decision, String motivo) {}
