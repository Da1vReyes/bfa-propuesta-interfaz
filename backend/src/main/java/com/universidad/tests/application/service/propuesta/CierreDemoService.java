package com.universidad.tests.application.service.propuesta;

import com.universidad.tests.application.service.AutorizacionService;
import com.universidad.tests.domain.exception.SinPermisoException;
import com.universidad.tests.domain.port.AlcanceSujetoPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Solo demo (perfil {@code propuesta}): cierra en el servidor la subprueba indicada como si su
 * tiempo hubiera vencido, para recorrer la batería sin esperar los tiempos oficiales. El cliente
 * sigue sin decidir el cierre de una evaluación real.
 */
@Service
public class CierreDemoService {
    private final JdbcTemplate jdbc;
    private final AutorizacionService auth;
    private final AlcanceSujetoPort alcance;

    public CierreDemoService(JdbcTemplate jdbc, AutorizacionService auth, AlcanceSujetoPort alcance) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.alcance = alcance;
    }

    @Transactional
    public void cerrar(long idEvaluacion, String codigo) {
        var sesion = auth.exigirPermiso("SUBPRUEBA_INICIAR");
        var sujeto =
                jdbc.queryForList(
                        "select id_sujeto from evaluacion where id_evaluacion=? and estado='EN_CURSO'",
                        Long.class,
                        idEvaluacion);
        if (sujeto.isEmpty())
            throw Errores.noEncontrado("EVALUACION_NO_ENCONTRADA", "No hay una evaluación en curso.");
        if (!alcance.estaAsignado(sesion.idCuenta(), sujeto.get(0))) throw new SinPermisoException();
        int n =
                jdbc.update(
                        """
                        update evaluacion_subprueba set estado='CERRADA',
                          fecha_inicio=coalesce(fecha_inicio,statement_timestamp()-interval '1 second'),
                          fecha_fin_limite=greatest(coalesce(fecha_inicio,statement_timestamp()-interval '1 second')+interval '1 millisecond',statement_timestamp()),
                          fecha_cierre=greatest(coalesce(fecha_inicio,statement_timestamp()-interval '1 second')+interval '1 millisecond',statement_timestamp())
                        where id_evaluacion=? and codigo=? and estado<>'CERRADA'
                        """,
                        idEvaluacion,
                        codigo);
        if (n == 0) throw Errores.conflicto("SUBPRUEBA_CERRADA", "La subprueba ya estaba cerrada.");
    }
}
