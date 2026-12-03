package com.universidad.tests.dto.request.propuesta;

import jakarta.validation.constraints.NotBlank;

/** Propuesta BFA: rol que pasa a ser el activo de la sesión. */
public record CambioRolRequest(@NotBlank String rol) {}
