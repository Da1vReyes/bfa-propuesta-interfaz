package com.universidad.tests.dto.response.propuesta;

import java.util.List;

/** Rol activo de la sesión y sus permisos, con los roles que la cuenta puede usar. */
public record RolSesionResponse(String rolActivo, List<String> permisos, List<String> roles) {}
