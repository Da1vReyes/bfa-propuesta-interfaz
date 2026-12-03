package com.universidad.tests.application.service.propuesta;

import com.universidad.tests.application.service.AutorizacionService;
import com.universidad.tests.domain.model.MatrizPermisos;
import com.universidad.tests.domain.model.Rol;
import com.universidad.tests.dto.response.propuesta.RolSesionResponse;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Propuesta BFA: una cuenta con varios roles (la cuenta de demo `user` es Sujeto y Psicólogo)
 * cambia el rol activo de su sesión sin volver a autenticarse. Solo entre roles de la cuenta.
 */
@Service
public class CambioRolSesionService {
    private final JdbcTemplate jdbc;
    private final AutorizacionService autorizacion;
    private final MatrizPermisos matriz = MatrizPermisos.aprobada();

    public CambioRolSesionService(JdbcTemplate jdbc, AutorizacionService autorizacion) {
        this.jdbc = jdbc;
        this.autorizacion = autorizacion;
    }

    @Transactional(readOnly = true)
    public RolSesionResponse actual() {
        var sesion = autorizacion.exigirSesion();
        return respuesta(sesion.idCuenta(), sesion.rolActivo());
    }

    @Transactional
    public RolSesionResponse cambiar(String rol) {
        var sesion = autorizacion.exigirSesion();
        if (!rolesDe(sesion.idCuenta()).contains(rol))
            throw Errores.regla("ROL_NO_ASIGNADO", "La cuenta no tiene ese rol.");
        jdbc.update("update sesion set rol_activo=? where id_sesion=?", rol, sesion.idSesion());
        return respuesta(sesion.idCuenta(), rol);
    }

    private List<String> rolesDe(Long idCuenta) {
        return jdbc.queryForList(
                "select rol from cuenta_rol where id_cuenta=? order by rol", String.class, idCuenta);
    }

    private RolSesionResponse respuesta(Long idCuenta, String rol) {
        return new RolSesionResponse(
                rol, matriz.permisosDe(Rol.valueOf(rol)).stream().sorted().toList(), rolesDe(idCuenta));
    }
}
