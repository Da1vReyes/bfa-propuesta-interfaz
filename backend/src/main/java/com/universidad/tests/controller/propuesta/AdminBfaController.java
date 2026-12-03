package com.universidad.tests.controller.propuesta;

import com.universidad.tests.application.service.propuesta.AdminBfaService;
import com.universidad.tests.dto.request.propuesta.AdminRequests;
import com.universidad.tests.dto.response.propuesta.AdminResponses;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Panel de administración de la propuesta BFA (rol Coordinador; fuera de DOC-05). */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminBfaController {
    private final AdminBfaService servicio;

    public AdminBfaController(AdminBfaService servicio) {
        this.servicio = servicio;
    }

    @GetMapping("/tests")
    public List<AdminResponses.Test> tests() {
        return servicio.tests();
    }

    @PostMapping("/tests")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminResponses.Creado crearTest(@Valid @RequestBody AdminRequests.CrearTest s) {
        return servicio.crearTest(s);
    }

    @PutMapping("/tests/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void editarTest(@PathVariable long id, @RequestBody AdminRequests.EditarTest s) {
        servicio.editarTest(id, s);
    }

    @DeleteMapping("/tests/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarTest(@PathVariable long id) {
        servicio.eliminarTest(id);
    }

    @PostMapping("/tests/{id}/version")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void accionVersion(@PathVariable long id, @Valid @RequestBody AdminRequests.AccionVersion s) {
        servicio.accionVersion(id, s.accion());
    }

    @PutMapping("/configuraciones/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void editarConfiguracion(
            @PathVariable long id, @RequestBody AdminRequests.EditarConfiguracion s) {
        servicio.editarConfiguracion(id, s);
    }

    @PostMapping("/configuraciones/{id}/preguntas")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminResponses.Creado crearPregunta(
            @PathVariable long id, @Valid @RequestBody AdminRequests.GuardarPregunta s) {
        return servicio.crearPregunta(id, s);
    }

    @PutMapping("/configuraciones/{id}/orden")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void ordenar(@PathVariable long id, @Valid @RequestBody AdminRequests.Orden s) {
        servicio.ordenar(id, s.preguntas());
    }

    @PutMapping("/preguntas/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void editarPregunta(
            @PathVariable long id, @Valid @RequestBody AdminRequests.GuardarPregunta s) {
        servicio.editarPregunta(id, s);
    }

    @DeleteMapping("/preguntas/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarPregunta(@PathVariable long id) {
        servicio.eliminarPregunta(id);
    }

    @GetMapping("/alumnos")
    public List<AdminResponses.Alumno> alumnos() {
        return servicio.alumnos();
    }

    @PostMapping("/alumnos")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminResponses.Creado crearAlumno(@Valid @RequestBody AdminRequests.CrearAlumno s) {
        return servicio.crearAlumno(s);
    }

    @PutMapping("/alumnos/{id}/acceso")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acceso(@PathVariable long id, @RequestBody AdminRequests.Acceso s) {
        servicio.acceso(id, s.habilitado());
    }

    @DeleteMapping("/alumnos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarAlumno(@PathVariable long id) {
        servicio.eliminarAlumno(id);
    }
}
