package com.universidad.tests.controller.propuesta;

import com.universidad.tests.application.service.propuesta.RevisionResultadoService;
import com.universidad.tests.dto.request.propuesta.PublicarRevisionRequest;
import com.universidad.tests.dto.request.propuesta.RecalculoRequest;
import com.universidad.tests.dto.request.propuesta.RevisionPalabraRequest;
import com.universidad.tests.dto.response.propuesta.BorradorRevisionResponse;
import com.universidad.tests.dto.response.propuesta.CalificacionPendienteResponse;
import com.universidad.tests.dto.response.propuesta.PublicacionResponse;
import com.universidad.tests.dto.response.propuesta.RecalculoResponse;
import com.universidad.tests.dto.response.propuesta.RevisionPalabraResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** E10–E12 (DOC-05) y dos lecturas de apoyo de la propuesta BFA. */
@RestController
public class RevisionResultadoController {
    private final RevisionResultadoService servicio;

    public RevisionResultadoController(RevisionResultadoService servicio) {
        this.servicio = servicio;
    }

    /** Propuesta: evaluaciones BFA finalizadas del profesional. */
    @GetMapping("/api/v1/calificaciones")
    public List<CalificacionPendienteResponse> pendientes() {
        return servicio.pendientes();
    }

    /** Propuesta: revisión candidata con las palabras de Fluidez Verbal. */
    @GetMapping("/api/v1/evaluaciones/{evaluacionId}/calificaciones/actual")
    public BorradorRevisionResponse borrador(@PathVariable long evaluacionId) {
        return servicio.borrador(evaluacionId);
    }

    /** E10. */
    @PutMapping(
            "/api/v1/evaluaciones/{evaluacionId}/calificaciones/{calificacionId}/palabras/{respuestaId}/revision")
    public RevisionPalabraResponse revisarPalabra(
            @PathVariable long evaluacionId,
            @PathVariable long calificacionId,
            @PathVariable long respuestaId,
            @Valid @RequestBody RevisionPalabraRequest solicitud) {
        return servicio.revisarPalabra(
                evaluacionId, calificacionId, respuestaId, solicitud.decision(), solicitud.motivo());
    }

    /** E11. */
    @PostMapping("/api/v1/evaluaciones/{evaluacionId}/recalculos")
    @ResponseStatus(HttpStatus.CREATED)
    public RecalculoResponse recalcular(
            @PathVariable long evaluacionId, @Valid @RequestBody RecalculoRequest solicitud) {
        return servicio.recalcular(evaluacionId, solicitud.motivo());
    }

    /** E12. */
    @PutMapping("/api/v1/evaluaciones/{evaluacionId}/resultados/vigente")
    public PublicacionResponse publicar(
            @PathVariable long evaluacionId, @Valid @RequestBody PublicarRevisionRequest solicitud) {
        return servicio.publicar(
                evaluacionId,
                solicitud.calificacionId(),
                solicitud.revisionVigenteEsperada(),
                solicitud.audiencia(),
                solicitud.motivo());
    }
}
