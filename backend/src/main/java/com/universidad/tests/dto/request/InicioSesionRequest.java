package com.universidad.tests.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Entrada E14; no normaliza ni incorpora reglas de fortaleza de contrasenas.
 * Propuesta BFA: el usuario puede no tener forma de correo (cuentas de demo `user` y `admin`) y
 * `rol` opcional elige el rol activo cuando la cuenta tiene varios.
 */
public record InicioSesionRequest(
        @NotBlank @JsonDeserialize(using = TextoSolicitudDeserializer.class) String correo,
        @NotNull
                @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
                @JsonDeserialize(using = TextoSolicitudDeserializer.class)
                String contrasena,
        String rol) {

    public InicioSesionRequest(String correo, String contrasena) {
        this(correo, contrasena, null);
    }

    @Override
    public String toString() {
        return "InicioSesionRequest[datos protegidos]";
    }
}
