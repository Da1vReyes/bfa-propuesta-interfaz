package com.universidad.tests.controller.propuesta;

import com.universidad.tests.application.service.propuesta.CambioRolSesionService;
import com.universidad.tests.dto.request.propuesta.CambioRolRequest;
import com.universidad.tests.dto.response.propuesta.RolSesionResponse;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Propuesta BFA: consultar y cambiar el rol activo de la sesión (fuera de DOC-05). */
@RestController
@RequestMapping("/api/v1/auth/sesion/rol")
public class SesionRolController {
    private final CambioRolSesionService servicio;

    public SesionRolController(CambioRolSesionService servicio) {
        this.servicio = servicio;
    }

    @GetMapping
    public RolSesionResponse actual() {
        return servicio.actual();
    }

    @PutMapping
    public RolSesionResponse cambiar(@Valid @RequestBody CambioRolRequest solicitud) {
        return servicio.cambiar(solicitud.rol());
    }
}
