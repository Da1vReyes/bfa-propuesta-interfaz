package com.universidad.tests.dto.response.propuesta;

import java.util.List;

/** Respuestas del panel de administración de la propuesta BFA (fuera de DOC-05). */
public final class AdminResponses {
    private AdminResponses() {}

    public record Version(long id, int numero, String estado) {}

    public record Opcion(String letra, String texto) {}

    public record Pregunta(
            long id,
            int numeroVisible,
            int ordenPresentacion,
            String enunciado,
            String recursoRef,
            List<Opcion> opciones,
            String clave) {}

    public record Subprueba(
            long idConfiguracion,
            String codigo,
            String nombre,
            Integer tiempoLimiteSegundos,
            Integer opciones,
            String instrucciones,
            List<Pregunta> preguntas) {}

    public record Test(long id, String codigo, String nombre, Version version, List<Subprueba> subpruebas) {}

    public record EvaluacionAlumno(long id, String estado, int cerradas, int total) {}

    public record Alumno(
            long id,
            String identificadorInstitucional,
            String nombres,
            String apellidos,
            String periodo,
            boolean habilitado,
            EvaluacionAlumno evaluacion) {}

    public record Creado(long id) {}
}
