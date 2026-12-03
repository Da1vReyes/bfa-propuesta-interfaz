package com.universidad.tests.dto.request.propuesta;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

/** Solicitudes del panel de administración de la propuesta BFA (fuera de DOC-05). */
public final class AdminRequests {
    private AdminRequests() {}

    public record CrearTest(@NotBlank String codigo, @NotBlank String nombre) {}

    public record EditarTest(String codigo, String nombre) {}

    public record AccionVersion(@NotNull @Pattern(regexp = "publicar|retirar|nueva") String accion) {}

    public record EditarConfiguracion(Integer tiempoLimiteSegundos, String instrucciones) {}

    public record Opcion(@NotBlank String letra, @NotBlank String texto) {}

    public record GuardarPregunta(
            @NotBlank String enunciado, @NotEmpty List<@Valid Opcion> opciones, String clave) {}

    public record Orden(@NotEmpty List<Long> preguntas) {}

    public record CrearAlumno(
            @NotBlank String identificadorInstitucional,
            @NotBlank String nombres,
            @NotBlank String apellidos) {}

    public record Acceso(boolean habilitado) {}
}
