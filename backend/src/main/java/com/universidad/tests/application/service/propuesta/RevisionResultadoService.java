package com.universidad.tests.application.service.propuesta;

import com.universidad.tests.application.service.AutorizacionService;
import com.universidad.tests.application.service.IdentidadSesion;
import com.universidad.tests.application.service.RegistroAuditoria;
import com.universidad.tests.domain.exception.SinPermisoException;
import com.universidad.tests.domain.model.MatrizPermisos;
import com.universidad.tests.domain.port.AlcanceSujetoPort;
import com.universidad.tests.dto.response.propuesta.BorradorRevisionResponse;
import com.universidad.tests.dto.response.propuesta.CalificacionPendienteResponse;
import com.universidad.tests.dto.response.propuesta.PublicacionResponse;
import com.universidad.tests.dto.response.propuesta.RecalculoResponse;
import com.universidad.tests.dto.response.propuesta.RevisionPalabraResponse;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * E10–E12 (DOC-05) de la propuesta BFA, más el borrador que necesita la pantalla de revisión y la
 * lista de evaluaciones por revisar. Permisos de {@link MatrizPermisos} y alcance por asignación.
 */
@Service
public class RevisionResultadoService {
    private static final Set<String> AUDIENCIAS =
            Set.of("SUJETO", "ACADEMICO", "COORDINADOR", "PSICOLOGO", "DECANO");

    private final JdbcTemplate jdbc;
    private final AutorizacionService auth;
    private final AlcanceSujetoPort alcance;
    private final RegistroAuditoria auditoria;
    private final CalificacionBfaService calificacion;

    public RevisionResultadoService(
            JdbcTemplate jdbc,
            AutorizacionService auth,
            AlcanceSujetoPort alcance,
            RegistroAuditoria auditoria,
            CalificacionBfaService calificacion) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.alcance = alcance;
        this.auditoria = auditoria;
        this.calificacion = calificacion;
    }

    /** Lista para el profesional: evaluaciones BFA finalizadas de sus sujetos asignados. */
    @Transactional(readOnly = true)
    public List<CalificacionPendienteResponse> pendientes() {
        var sesion = auth.exigirSesion();
        if (!sesion.tienePermiso(MatrizPermisos.REVISAR_FLUIDEZ)
                && !sesion.tienePermiso(MatrizPermisos.PUBLICAR_RESULTADOS))
            throw new SinPermisoException();
        return jdbc.query(
                """
                select e.id_evaluacion,s.id_sujeto,s.nombres||' '||s.apellidos as sujeto,e.fecha_fin,r.estado,
                  (select max(v.numero_revision) from revision_resultado v where v.id_resultado=r.id_resultado) as revision,
                  (select count(*) from revision_palabra_fv p where p.decision='PENDIENTE' and p.id_revision_resultado=
                     (select v.id_revision_resultado from revision_resultado v where v.id_resultado=r.id_resultado
                      order by v.numero_revision desc limit 1)) as pendientes
                from evaluacion e
                join test t on t.id_test=e.id_test and t.codigo='BFA'
                join sujeto s using(id_sujeto)
                join cuenta_sujeto_asignado a on a.id_sujeto=e.id_sujeto and a.id_cuenta=?
                left join resultado r on r.id_evaluacion=e.id_evaluacion
                where e.estado='FINALIZADA'
                order by e.fecha_fin desc
                """,
                (rs, n) ->
                        new CalificacionPendienteResponse(
                                rs.getLong(1),
                                rs.getLong(2),
                                rs.getString(3),
                                rs.getObject(4, OffsetDateTime.class),
                                rs.getString(5),
                                (Integer) rs.getObject(6),
                                rs.getInt(7)),
                sesion.idCuenta());
    }

    /** Revisión candidata (la última) con sus palabras de FV. */
    @Transactional(readOnly = true)
    public BorradorRevisionResponse borrador(long idEvaluacion) {
        exigir(MatrizPermisos.REVISAR_FLUIDEZ, idEvaluacion);
        var resultado = resultadoDe(idEvaluacion);
        var ultima =
                jdbc.queryForList(
                        "select id_revision_resultado,numero_revision,estado_revision from revision_resultado where id_resultado=? order by numero_revision desc limit 1",
                        resultado.id());
        Integer vigente = numeroVigente(resultado.id());
        if (ultima.isEmpty())
            return new BorradorRevisionResponse(null, null, null, vigente, resultado.estado(), List.of());
        long idRevision = ((Number) ultima.get(0).get("id_revision_resultado")).longValue();
        var palabras =
                jdbc.query(
                        """
                        select r.id_respuesta_evaluacion,r.orden_entrada,r.valor_texto,p.decision,p.motivo
                        from revision_palabra_fv p join respuesta_evaluacion r using(id_respuesta_evaluacion)
                        where p.id_revision_resultado=? order by r.orden_entrada
                        """,
                        (rs, n) ->
                                new BorradorRevisionResponse.Palabra(
                                        rs.getLong(1),
                                        rs.getInt(2),
                                        rs.getString(3),
                                        rs.getString(4),
                                        rs.getString(5)),
                        idRevision);
        return new BorradorRevisionResponse(
                idRevision,
                ((Number) ultima.get(0).get("numero_revision")).intValue(),
                (String) ultima.get(0).get("estado_revision"),
                vigente,
                resultado.estado(),
                palabras);
    }

    /** E10. */
    @Transactional
    public RevisionPalabraResponse revisarPalabra(
            long idEvaluacion, long idRevision, long idRespuesta, String decision, String motivo) {
        var sesion = exigir(MatrizPermisos.REVISAR_FLUIDEZ, idEvaluacion);
        var revision =
                jdbc.queryForList(
                        "select v.estado_revision from revision_resultado v join resultado r using(id_resultado) where v.id_revision_resultado=? and r.id_evaluacion=?",
                        idRevision,
                        idEvaluacion);
        if (revision.isEmpty())
            throw Errores.noEncontrado("CALIFICACION_NO_ENCONTRADA", "La calificación no existe.");
        if ("VALIDADA".equals(revision.get(0).get("estado_revision")))
            throw Errores.conflicto(
                    "REVISION_COMPLETADA", "Esta revisión ya se validó. Pide un recálculo (E11).");
        Integer esFv =
                jdbc.queryForObject(
                        "select count(*) from respuesta_evaluacion where id_respuesta_evaluacion=? and id_evaluacion=? and id_pregunta is null",
                        Integer.class,
                        idRespuesta,
                        idEvaluacion);
        if (esFv == null || esFv == 0)
            throw Errores.regla(
                    "RESPUESTA_NO_FV", "La respuesta no es una palabra de Fluidez Verbal de esta evaluación.");
        String motivoFinal =
                "INVALIDA".equals(decision) && (motivo == null || motivo.isBlank())
                        ? "No válida según el profesional"
                        : motivo;
        var fila =
                jdbc.queryForMap(
                        """
                        insert into revision_palabra_fv(id_revision_resultado,id_respuesta_evaluacion,decision,motivo,origen_decision,id_cuenta)
                        values (?,?,?,?,'PROFESIONAL',?)
                        on conflict(id_revision_resultado,id_respuesta_evaluacion) do update
                          set decision=excluded.decision,motivo=excluded.motivo,origen_decision='PROFESIONAL',
                              id_cuenta=excluded.id_cuenta,fecha_decision=statement_timestamp()
                        returning id_revision_palabra_fv,decision,origen_decision,fecha_decision
                        """,
                        idRevision,
                        idRespuesta,
                        decision,
                        motivoFinal,
                        sesion.idCuenta());
        auditoria.registrar(
                sesion.idCuenta(), "REVISAR_PALABRA", "REVISION_PALABRA_FV", idRespuesta, idEvaluacion);
        return new RevisionPalabraResponse(
                ((Number) fila.get("id_revision_palabra_fv")).longValue(),
                idRevision,
                idRespuesta,
                (String) fila.get("decision"),
                (String) fila.get("origen_decision"),
                ((java.sql.Timestamp) fila.get("fecha_decision")).toInstant().atOffset(java.time.ZoneOffset.UTC));
    }

    /** E11: nueva revisión con las decisiones vigentes; sin pendientes queda VALIDADA. */
    @Transactional
    public RecalculoResponse recalcular(long idEvaluacion, String motivo) {
        var sesion = exigir(MatrizPermisos.RECALCULAR_BFA, idEvaluacion);
        var revision = calificacion.calcular(idEvaluacion, motivo, sesion.idCuenta(), true);
        auditoria.registrar(
                sesion.idCuenta(), "RECALCULAR", "REVISION_RESULTADO", revision.idRevision(), idEvaluacion);
        return new RecalculoResponse(
                revision.idResultado(), revision.idRevision(), revision.numero(), revision.estado());
    }

    /** E12: publica una revisión validada si la vigente es la esperada. */
    @Transactional
    public PublicacionResponse publicar(
            long idEvaluacion,
            long idRevision,
            Integer vigenteEsperada,
            List<String> audiencia,
            String motivo) {
        var sesion = exigir(MatrizPermisos.PUBLICAR_RESULTADOS, idEvaluacion);
        var resultado = resultadoDe(idEvaluacion);
        jdbc.queryForList("select 1 from resultado where id_resultado=? for update", resultado.id());
        Integer vigente = numeroVigente(resultado.id());
        var revision =
                jdbc.queryForList(
                        "select numero_revision,estado_revision from revision_resultado where id_revision_resultado=? and id_resultado=?",
                        idRevision,
                        resultado.id());
        if (revision.isEmpty())
            throw Errores.noEncontrado("CALIFICACION_NO_ENCONTRADA", "La calificación no existe.");
        int numero = ((Number) revision.get(0).get("numero_revision")).intValue();
        if (vigente != null && vigente == numero)
            return new PublicacionResponse(resultado.id(), idRevision, numero, resultado.estado());
        if (!java.util.Objects.equals(vigente, vigenteEsperada))
            throw Errores.conflicto(
                    "REVISION_VIGENTE_CAMBIO", "La revisión vigente cambió. Vuelve a cargar el resultado.");
        if (!"VALIDADA".equals(revision.get(0).get("estado_revision")))
            throw Errores.conflicto(
                    "REVISION_NO_PUBLICABLE", "La revisión todavía no está validada.");
        if (audiencia != null && !audiencia.isEmpty()) {
            if (!AUDIENCIAS.containsAll(audiencia)) throw Errores.invalida("Audiencia no válida.");
            jdbc.update(
                    "update revision_resultado set audiencia=?::text[] where id_revision_resultado=?",
                    "{" + String.join(",", audiencia) + "}",
                    idRevision);
        }
        jdbc.update(
                "update revision_resultado set motivo=coalesce(motivo,?) where id_revision_resultado=?",
                motivo,
                idRevision);
        jdbc.update(
                "update resultado set referencia_revision_vigente=?,estado='DISPONIBLE' where id_resultado=?",
                idRevision,
                resultado.id());
        auditoria.registrar(
                sesion.idCuenta(), "PUBLICAR_RESULTADO", "RESULTADO", resultado.id(), idEvaluacion);
        return new PublicacionResponse(resultado.id(), idRevision, numero, "DISPONIBLE");
    }

    private IdentidadSesion exigir(String permiso, long idEvaluacion) {
        var sesion = auth.exigirPermiso(permiso);
        var sujeto =
                jdbc.queryForList("select id_sujeto from evaluacion where id_evaluacion=?", Long.class, idEvaluacion);
        if (sujeto.isEmpty())
            throw Errores.noEncontrado("EVALUACION_NO_ENCONTRADA", "La evaluación no existe.");
        if (!alcance.estaAsignado(sesion.idCuenta(), sujeto.get(0))) throw new SinPermisoException();
        return sesion;
    }

    private record Resultado(long id, String estado) {}

    private Resultado resultadoDe(long idEvaluacion) {
        var filas =
                jdbc.queryForList(
                        "select id_resultado,estado from resultado where id_evaluacion=?", idEvaluacion);
        if (filas.isEmpty())
            throw Errores.noEncontrado("RESULTADO_NO_ENCONTRADO", "La evaluación todavía no tiene resultado.");
        return new Resultado(
                ((Number) filas.get(0).get("id_resultado")).longValue(), (String) filas.get(0).get("estado"));
    }

    private Integer numeroVigente(long idResultado) {
        var filas =
                jdbc.queryForList(
                        "select v.numero_revision from resultado r join revision_resultado v on v.id_revision_resultado=r.referencia_revision_vigente where r.id_resultado=?",
                        Integer.class,
                        idResultado);
        return filas.isEmpty() ? null : filas.get(0);
    }
}
