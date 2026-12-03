package com.universidad.tests.controller.propuesta;

import com.universidad.tests.application.service.propuesta.CierreDemoService;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Solo demo: «Saltar sección» cierra la subprueba en el servidor. No existe fuera del perfil propuesta. */
@RestController
@Profile("propuesta")
public class CierreDemoController {
    private final CierreDemoService servicio;

    public CierreDemoController(CierreDemoService servicio) {
        this.servicio = servicio;
    }

    @PostMapping("/api/v1/evaluaciones/{evaluacionId}/subpruebas/{codigo}/cerrar-demo")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cerrar(@PathVariable long evaluacionId, @PathVariable String codigo) {
        servicio.cerrar(evaluacionId, codigo);
    }
}
