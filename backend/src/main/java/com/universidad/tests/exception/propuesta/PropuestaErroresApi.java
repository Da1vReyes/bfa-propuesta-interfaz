package com.universidad.tests.exception.propuesta;

import com.universidad.tests.domain.exception.ErrorNegocioException;
import com.universidad.tests.dto.response.ErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Errores de los endpoints de la propuesta BFA con el formato común (Documento general §5.2.2).
 * Sesión y permisos los responde el manejador global de seguridad.
 */
@org.springframework.core.annotation.Order(org.springframework.core.Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(basePackages = "com.universidad.tests.controller.propuesta")
public class PropuestaErroresApi {

    @ExceptionHandler(ErrorNegocioException.class)
    public ResponseEntity<ErrorResponse> negocio(ErrorNegocioException e, HttpServletRequest r) {
        HttpStatus estado =
                switch (e.getTipo()) {
                    case SOLICITUD_INVALIDA -> HttpStatus.BAD_REQUEST;
                    case SIN_PERMISO -> HttpStatus.FORBIDDEN;
                    case NO_ENCONTRADO -> HttpStatus.NOT_FOUND;
                    case CONFLICTO -> HttpStatus.CONFLICT;
                    case REGLA_DE_NEGOCIO -> HttpStatus.UNPROCESSABLE_ENTITY;
                };
        List<ErrorResponse.DetalleCampo> detalles =
                e.getDetalles().stream()
                        .map(d -> new ErrorResponse.DetalleCampo(d.campo(), d.mensaje()))
                        .toList();
        return responder(estado, e.getCodigo(), e.getMessage(), r, detalles);
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<ErrorResponse> invalida(Exception e, HttpServletRequest r) {
        return responder(
                HttpStatus.BAD_REQUEST,
                "SOLICITUD_INVALIDA",
                "La solicitud tiene datos inválidos o incompletos.",
                r,
                List.of());
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> integridad(
            DataIntegrityViolationException e, HttpServletRequest r) {
        return responder(
                HttpStatus.CONFLICT,
                "CONFLICTO_DE_DATOS",
                "La base de datos rechazó el cambio porque rompe una regla de integridad.",
                r,
                List.of());
    }

    @ExceptionHandler(org.springframework.dao.DataAccessException.class)
    public ResponseEntity<ErrorResponse> datos(
            org.springframework.dao.DataAccessException e, HttpServletRequest r) {
        org.slf4j.LoggerFactory.getLogger(PropuestaErroresApi.class)
                .error("Error de datos en {}: {}", r.getRequestURI(), e.getMostSpecificCause().getMessage());
        return responder(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "ERROR_DE_DATOS",
                "No se pudo guardar el cambio. Intenta de nuevo.",
                r,
                List.of());
    }

    private static ResponseEntity<ErrorResponse> responder(
            HttpStatus estado,
            String codigo,
            String mensaje,
            HttpServletRequest r,
            List<ErrorResponse.DetalleCampo> detalles) {
        return ResponseEntity.status(estado)
                .body(
                        new ErrorResponse(
                                Instant.now(),
                                estado.value(),
                                codigo,
                                mensaje,
                                r.getRequestURI(),
                                detalles));
    }
}
