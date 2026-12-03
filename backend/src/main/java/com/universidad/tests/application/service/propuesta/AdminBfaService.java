package com.universidad.tests.application.service.propuesta;

import com.universidad.tests.application.service.AutorizacionService;
import com.universidad.tests.application.service.PublicacionVersionFormularioService;
import com.universidad.tests.application.service.VersionFormularioService;
import com.universidad.tests.domain.model.MatrizPermisos;
import com.universidad.tests.domain.port.HashContrasenasPort;
import com.universidad.tests.dto.request.propuesta.AdminRequests;
import com.universidad.tests.dto.response.propuesta.AdminResponses;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Panel de administración de la propuesta BFA (rol Coordinador). Reúne en llamadas simples lo que
 * el contrato reparte en E18, E25–E31: tests con su versión vigente, preguntas con su clave y los
 * alumnos con su avance. Crear o borrar un test entero no está en DOC-05: es propuesta.
 */
@Service
public class AdminBfaService {
    private final JdbcTemplate jdbc;
    private final AutorizacionService auth;
    private final PublicacionVersionFormularioService publicacion;
    private final VersionFormularioService versiones;
    private final HashContrasenasPort hash;

    public AdminBfaService(
            JdbcTemplate jdbc,
            AutorizacionService auth,
            PublicacionVersionFormularioService publicacion,
            VersionFormularioService versiones,
            HashContrasenasPort hash) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.publicacion = publicacion;
        this.versiones = versiones;
        this.hash = hash;
    }

    /* ======================= Tests ======================= */

    @Transactional(readOnly = true)
    public List<AdminResponses.Test> tests() {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        List<AdminResponses.Test> tests = new ArrayList<>();
        for (var t : jdbc.queryForList("select id_test,codigo,nombre from test order by id_test")) {
            long idTest = ((Number) t.get("id_test")).longValue();
            var v =
                    jdbc.queryForList(
                            """
                            select id_version_formulario,estado,n from (
                              select id_version_formulario,estado,row_number() over (order by id_version_formulario) n
                              from version_formulario where id_test=?) x
                            order by id_version_formulario desc limit 1
                            """,
                            idTest);
            if (v.isEmpty()) continue;
            long idVersion = ((Number) v.get(0).get("id_version_formulario")).longValue();
            tests.add(
                    new AdminResponses.Test(
                            idTest,
                            (String) t.get("codigo"),
                            (String) t.get("nombre"),
                            new AdminResponses.Version(
                                    idVersion,
                                    ((Number) v.get(0).get("n")).intValue(),
                                    (String) v.get(0).get("estado")),
                            subpruebas(idVersion)));
        }
        return tests;
    }

    private List<AdminResponses.Subprueba> subpruebas(long idVersion) {
        Long idClave = claveDe(idVersion);
        List<AdminResponses.Subprueba> lista = new ArrayList<>();
        for (var c :
                jdbc.queryForList(
                        """
                        select c.id_configuracion_subprueba,s.codigo,s.nombre,c.tiempo_limite_segundos,
                               c.opciones_esperadas,c.instrucciones_ref,c.tipo_respuesta
                        from configuracion_subprueba c join subprueba s using(id_subprueba)
                        where c.id_version_formulario=? order by c.orden_aplicacion
                        """,
                        idVersion)) {
            long idConfig = ((Number) c.get("id_configuracion_subprueba")).longValue();
            boolean libre = "TEXTO_LIBRE".equals(c.get("tipo_respuesta"));
            lista.add(
                    new AdminResponses.Subprueba(
                            idConfig,
                            (String) c.get("codigo"),
                            (String) c.get("nombre"),
                            (Integer) c.get("tiempo_limite_segundos"),
                            libre ? null : (Integer) c.get("opciones_esperadas"),
                            (String) c.get("instrucciones_ref"),
                            libre ? List.of() : preguntas(idConfig, idClave)));
        }
        return lista;
    }

    private List<AdminResponses.Pregunta> preguntas(long idConfig, Long idClave) {
        Map<Long, List<AdminResponses.Opcion>> opciones = new LinkedHashMap<>();
        jdbc.query(
                """
                select o.id_pregunta,o.codigo,coalesce(o.recurso_ref,o.texto) from opcion_respuesta o
                join pregunta p using(id_pregunta) where p.id_configuracion_subprueba=?
                order by o.id_pregunta,o.orden_presentacion
                """,
                rs -> {
                    opciones.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                            .add(new AdminResponses.Opcion(rs.getString(2), rs.getString(3)));
                },
                idConfig);
        return jdbc.query(
                """
                select p.id_pregunta,p.numero_visible,p.orden_presentacion,p.enunciado,p.recurso_ref,o.codigo
                from pregunta p
                left join entrada_clave_bfa k on k.id_pregunta=p.id_pregunta and k.id_clave=?
                left join opcion_respuesta o on o.id_opcion=k.id_opcion_correcta
                where p.id_configuracion_subprueba=? order by p.orden_presentacion
                """,
                (rs, n) ->
                        new AdminResponses.Pregunta(
                                rs.getLong(1),
                                rs.getInt(2),
                                rs.getInt(3),
                                rs.getString(4),
                                rs.getString(5),
                                opciones.getOrDefault(rs.getLong(1), List.of()),
                                rs.getString(6)),
                idClave,
                idConfig);
    }

    @Transactional
    public AdminResponses.Creado crearTest(AdminRequests.CrearTest s) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        Integer existe =
                jdbc.queryForObject(
                        "select count(*) from test where upper(codigo)=upper(?)", Integer.class, s.codigo());
        if (existe != null && existe > 0)
            throw Errores.conflicto("TEST_DUPLICADO", "Ya existe un test con ese código.");
        long idTest =
                jdbc.queryForObject(
                        "insert into test(codigo,nombre) values (?,?) returning id_test",
                        Long.class,
                        s.codigo().trim().toUpperCase(),
                        s.nombre().trim());
        long idSubprueba =
                jdbc.queryForObject(
                        "insert into subprueba(id_test,codigo,nombre) values (?,'P1','Parte 1') returning id_subprueba",
                        Long.class,
                        idTest);
        long idVersion =
                jdbc.queryForObject(
                        "insert into version_formulario(id_test,codigo_version,fuente_ref) values (?,'1','Panel de administración') returning id_version_formulario",
                        Long.class,
                        idTest);
        jdbc.update(
                "insert into configuracion_subprueba(id_version_formulario,id_subprueba,orden_aplicacion,tiempo_limite_segundos,tipo_respuesta,instrucciones_ref,opciones_esperadas) values (?,?,1,600,'SELECCION','Instrucciones pendientes.',4)",
                idVersion,
                idSubprueba);
        return new AdminResponses.Creado(idTest);
    }

    @Transactional
    public void editarTest(long idTest, AdminRequests.EditarTest s) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        if (s.codigo() != null && !s.codigo().isBlank())
            jdbc.update("update test set codigo=? where id_test=?", s.codigo().trim().toUpperCase(), idTest);
        if (s.nombre() != null && !s.nombre().isBlank())
            jdbc.update("update test set nombre=? where id_test=?", s.nombre().trim(), idTest);
    }

    @Transactional
    public void eliminarTest(long idTest) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        if (cuenta("select count(*) from evaluacion where id_test=?", idTest) > 0)
            throw Errores.conflicto("TEST_CON_EVALUACIONES", "No se puede borrar: ya tiene evaluaciones.");
        if (cuenta("select count(*) from version_formulario where id_test=? and estado<>'BORRADOR'", idTest) > 0)
            throw Errores.conflicto(
                    "TEST_PUBLICADO", "No se puede borrar un test con versiones publicadas o retiradas.");
        String versionesDe = "select id_version_formulario from version_formulario where id_test=?";
        jdbc.update("delete from entrada_clave_bfa where id_clave in (select id_clave from version_clave_bfa where id_version_formulario in (" + versionesDe + "))", idTest);
        jdbc.update("delete from version_clave_bfa where id_version_formulario in (" + versionesDe + ")", idTest);
        jdbc.update("delete from asignacion_baremo_bfa where id_version_formulario in (" + versionesDe + ")", idTest);
        jdbc.update("delete from regla_calificacion where id_version_formulario in (" + versionesDe + ")", idTest);
        jdbc.update("delete from opcion_respuesta where id_pregunta in (select p.id_pregunta from pregunta p join configuracion_subprueba c using(id_configuracion_subprueba) where c.id_version_formulario in (" + versionesDe + "))", idTest);
        jdbc.update("delete from pregunta where id_configuracion_subprueba in (select id_configuracion_subprueba from configuracion_subprueba where id_version_formulario in (" + versionesDe + "))", idTest);
        jdbc.update("delete from configuracion_subprueba where id_version_formulario in (" + versionesDe + ")", idTest);
        jdbc.update("delete from version_formulario where id_test=?", idTest);
        jdbc.update("delete from escala where id_test=?", idTest);
        jdbc.update("delete from subprueba where id_test=?", idTest);
        jdbc.update("delete from test where id_test=?", idTest);
    }

    /** Publicar (E31), retirar o abrir una versión nueva en borrador (E25) con su clave copiada. */
    @Transactional
    public void accionVersion(long idTest, String accion) {
        var sesion = auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        var ultima =
                jdbc.queryForList(
                        "select id_version_formulario,estado from version_formulario where id_test=? order by id_version_formulario desc limit 1",
                        idTest);
        if (ultima.isEmpty()) throw Errores.noEncontrado("TEST_NO_ENCONTRADO", "El test no existe.");
        long idVersion = ((Number) ultima.get(0).get("id_version_formulario")).longValue();
        String estado = (String) ultima.get(0).get("estado");
        switch (accion) {
            case "publicar" -> publicar(idVersion, estado, sesion.idCuenta());
            case "retirar" -> {
                if (!"PUBLICADA".equals(estado))
                    throw Errores.conflicto("VERSION_NO_PUBLICADA", "Solo se retira una versión publicada.");
                jdbc.update("update version_formulario set estado='RETIRADA' where id_version_formulario=?", idVersion);
            }
            default -> nuevaVersion(idTest, idVersion, estado);
        }
    }

    private void publicar(long idVersion, String estado, long idCuenta) {
        if (!"BORRADOR".equals(estado))
            throw Errores.conflicto("VERSION_NO_EDITABLE", "La versión no está en borrador.");
        int sinClave =
                cuenta(
                        """
                        select count(*) from pregunta p join configuracion_subprueba c using(id_configuracion_subprueba)
                        where c.id_version_formulario=? and c.tipo_respuesta='SELECCION'
                          and not exists (select 1 from entrada_clave_bfa k join version_clave_bfa v using(id_clave)
                                          where v.id_version_formulario=? and k.id_pregunta=p.id_pregunta)
                        """,
                        idVersion,
                        idVersion);
        if (sinClave > 0)
            throw Errores.regla("VERSION_INCOMPLETA", sinClave + " preguntas no tienen respuesta correcta.");
        try {
            publicacion.publicar(idVersion, "Publicada desde el panel de administración");
        } catch (IllegalStateException | IllegalArgumentException e) {
            throw Errores.regla("VERSION_INCOMPLETA", e.getMessage());
        }
        // Insumos de calificación de la versión publicada: clave aprobada, regla y baremo.
        jdbc.update(
                "update version_clave_bfa set estado='APROBADA',evidencia_aprobacion='Publicada desde el panel' where id_version_formulario=? and estado='BORRADOR'",
                idVersion);
        long idTest =
                jdbc.queryForObject(
                        "select id_test from version_formulario where id_version_formulario=?", Long.class, idVersion);
        var anterior =
                jdbc.queryForList(
                        """
                        select g.version,a.id_baremo from regla_calificacion g
                        join version_formulario v using(id_version_formulario)
                        left join asignacion_baremo_bfa a on a.id_version_formulario=g.id_version_formulario and a.version_reglas=g.version and a.estado='APROBADO'
                        where v.id_test=? and g.estado='APROBADA' and v.id_version_formulario<>? order by g.id_regla_calificacion desc limit 1
                        """,
                        idTest,
                        idVersion);
        String reglas = anterior.isEmpty() ? "propuesta-1" : (String) anterior.get(0).get("version");
        jdbc.update(
                "insert into regla_calificacion(id_version_formulario,version,estado,referencia_especificacion,evidencia_aprobacion) values (?,?,'APROBADA','Documento BFA §2.5 · regla de la propuesta','Publicada desde el panel') on conflict do nothing",
                idVersion,
                reglas);
        if (!anterior.isEmpty() && anterior.get(0).get("id_baremo") != null)
            jdbc.update(
                    "insert into asignacion_baremo_bfa(id_baremo,id_version_formulario,version_reglas,estado,evidencia_aprobacion) values (?,?,?,'APROBADO','Publicada desde el panel') on conflict do nothing",
                    anterior.get(0).get("id_baremo"),
                    idVersion,
                    reglas);
    }

    private void nuevaVersion(long idTest, long idAnterior, String estado) {
        if ("BORRADOR".equals(estado))
            throw Errores.conflicto("VERSION_EN_BORRADOR", "Ya hay una versión en borrador.");
        int numero = cuenta("select count(*) from version_formulario where id_test=?", idTest) + 1;
        var nueva =
                versiones.crearBorradorDesdeUltimaPublicada(
                        idTest, String.valueOf(numero), null, "Panel de administración");
        long idNueva = nueva.getIdVersionFormulario();
        // La copia de E25 no incluye la clave: se copia emparejando subprueba, número y letra.
        Long claveAnterior = claveDe(idAnterior);
        if (claveAnterior == null) return;
        long clave = claveBorrador(idNueva);
        jdbc.update(
                """
                insert into entrada_clave_bfa(id_clave,id_pregunta,id_opcion_correcta)
                select ?,pn.id_pregunta,onv.id_opcion
                from entrada_clave_bfa k
                join pregunta pa on pa.id_pregunta=k.id_pregunta
                join configuracion_subprueba ca on ca.id_configuracion_subprueba=pa.id_configuracion_subprueba
                join opcion_respuesta oa on oa.id_opcion=k.id_opcion_correcta
                join configuracion_subprueba cn on cn.id_version_formulario=? and cn.id_subprueba=ca.id_subprueba
                join pregunta pn on pn.id_configuracion_subprueba=cn.id_configuracion_subprueba and pn.numero_visible=pa.numero_visible
                join opcion_respuesta onv on onv.id_pregunta=pn.id_pregunta and onv.codigo=oa.codigo
                where k.id_clave=?
                """,
                clave,
                idNueva,
                claveAnterior);
    }

    /* ======================= Subpruebas y preguntas ======================= */

    @Transactional
    public void editarConfiguracion(long idConfig, AdminRequests.EditarConfiguracion s) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        exigirBorrador(versionDeConfiguracion(idConfig));
        if (s.tiempoLimiteSegundos() != null) {
            if (s.tiempoLimiteSegundos() <= 0) throw Errores.invalida("El tiempo debe ser mayor que cero.");
            jdbc.update(
                    "update configuracion_subprueba set tiempo_limite_segundos=? where id_configuracion_subprueba=?",
                    s.tiempoLimiteSegundos(),
                    idConfig);
        }
        if (s.instrucciones() != null && !s.instrucciones().isBlank())
            jdbc.update(
                    "update configuracion_subprueba set instrucciones_ref=? where id_configuracion_subprueba=?",
                    s.instrucciones().trim(),
                    idConfig);
    }

    @Transactional
    public AdminResponses.Creado crearPregunta(long idConfig, AdminRequests.GuardarPregunta s) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        long idVersion = versionDeConfiguracion(idConfig);
        exigirBorrador(idVersion);
        int numero =
                cuenta("select coalesce(max(orden_presentacion),0) from pregunta where id_configuracion_subprueba=?", idConfig) + 1;
        long idPregunta =
                jdbc.queryForObject(
                        "insert into pregunta(id_configuracion_subprueba,numero_visible,orden_presentacion,enunciado) values (?,?,?,?) returning id_pregunta",
                        Long.class,
                        idConfig,
                        String.valueOf(numero),
                        numero,
                        s.enunciado().trim());
        guardarOpciones(idVersion, idPregunta, s);
        return new AdminResponses.Creado(idPregunta);
    }

    @Transactional
    public void editarPregunta(long idPregunta, AdminRequests.GuardarPregunta s) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        long idVersion = versionDePregunta(idPregunta);
        exigirBorrador(idVersion);
        jdbc.update("update pregunta set enunciado=? where id_pregunta=?", s.enunciado().trim(), idPregunta);
        guardarOpciones(idVersion, idPregunta, s);
    }

    private void guardarOpciones(long idVersion, long idPregunta, AdminRequests.GuardarPregunta s) {
        long clave = claveBorrador(idVersion);
        jdbc.update("delete from entrada_clave_bfa where id_pregunta=?", idPregunta);
        // Las figuras ya existentes conservan su recurso; el texto nuevo reemplaza al anterior.
        Map<String, String> recursos = new LinkedHashMap<>();
        jdbc.query(
                "select codigo,recurso_ref from opcion_respuesta where id_pregunta=?",
                rs -> {
                    recursos.put(rs.getString(1), rs.getString(2));
                },
                idPregunta);
        jdbc.update("delete from opcion_respuesta where id_pregunta=?", idPregunta);
        int orden = 1;
        for (var o : s.opciones()) {
            boolean figura = o.texto().startsWith("/material/");
            jdbc.update(
                    "insert into opcion_respuesta(id_pregunta,codigo,orden_presentacion,texto,recurso_ref) values (?,?,?,?,?)",
                    idPregunta,
                    o.letra(),
                    orden++,
                    figura ? o.letra() : o.texto().trim(),
                    figura ? o.texto() : recursos.get(o.letra()));
        }
        if (s.clave() != null && !s.clave().isBlank())
            jdbc.update(
                    "insert into entrada_clave_bfa(id_clave,id_pregunta,id_opcion_correcta) select ?,?,id_opcion from opcion_respuesta where id_pregunta=? and codigo=?",
                    clave,
                    idPregunta,
                    idPregunta,
                    s.clave());
    }

    @Transactional
    public void eliminarPregunta(long idPregunta) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        exigirBorrador(versionDePregunta(idPregunta));
        long idConfig =
                jdbc.queryForObject(
                        "select id_configuracion_subprueba from pregunta where id_pregunta=?", Long.class, idPregunta);
        jdbc.update("delete from entrada_clave_bfa where id_pregunta=?", idPregunta);
        jdbc.update("delete from opcion_respuesta where id_pregunta=?", idPregunta);
        jdbc.update("delete from pregunta where id_pregunta=?", idPregunta);
        renumerar(idConfig, jdbc.queryForList(
                "select id_pregunta from pregunta where id_configuracion_subprueba=? order by orden_presentacion",
                Long.class,
                idConfig));
    }

    @Transactional
    public void ordenar(long idConfig, List<Long> preguntas) {
        auth.exigirPermiso(MatrizPermisos.CONFIGURAR_BFA);
        exigirBorrador(versionDeConfiguracion(idConfig));
        renumerar(idConfig, preguntas);
    }

    /** Dos pasos para no chocar con la unicidad de número y orden dentro de la subprueba. */
    private void renumerar(long idConfig, List<Long> preguntas) {
        for (int i = 0; i < preguntas.size(); i++)
            jdbc.update(
                    "update pregunta set numero_visible=?,orden_presentacion=? where id_pregunta=? and id_configuracion_subprueba=?",
                    String.valueOf(10000 + i),
                    10000 + i,
                    preguntas.get(i),
                    idConfig);
        for (int i = 0; i < preguntas.size(); i++)
            jdbc.update(
                    "update pregunta set numero_visible=?,orden_presentacion=? where id_pregunta=?",
                    String.valueOf(i + 1),
                    i + 1,
                    preguntas.get(i));
    }

    /* ======================= Alumnos ======================= */

    @Transactional(readOnly = true)
    public List<AdminResponses.Alumno> alumnos() {
        var sesion = auth.exigirPermiso(MatrizPermisos.SUJETO_CREAR);
        return jdbc.query(
                """
                select s.id_sujeto,s.codigo_institucional,s.nombres,s.apellidos,
                  coalesce((select p.codigo from evaluacion e join periodo p using(id_periodo)
                            where e.id_sujeto=s.id_sujeto order by e.id_evaluacion desc limit 1),
                           (select codigo from periodo where activo order by id_periodo desc limit 1)) as periodo,
                  exists(select 1 from cuenta_sujeto_asignado a join cuenta c using(id_cuenta)
                         join cuenta_rol r on r.id_cuenta=c.id_cuenta and r.rol='SUJETO'
                         where a.id_sujeto=s.id_sujeto and c.estado='ACTIVA') as habilitado,
                  e.id_evaluacion,e.estado,
                  (select count(*) from evaluacion_subprueba x where x.id_evaluacion=e.id_evaluacion and x.estado='CERRADA') as cerradas,
                  (select count(*) from evaluacion_subprueba x where x.id_evaluacion=e.id_evaluacion) as total
                from sujeto s
                join cuenta_sujeto_asignado yo on yo.id_sujeto=s.id_sujeto and yo.id_cuenta=?
                left join lateral (select id_evaluacion,estado from evaluacion where id_sujeto=s.id_sujeto
                                   order by id_evaluacion desc limit 1) e on true
                order by s.id_sujeto
                """,
                (rs, n) ->
                        new AdminResponses.Alumno(
                                rs.getLong("id_sujeto"),
                                rs.getString("codigo_institucional"),
                                rs.getString("nombres"),
                                rs.getString("apellidos"),
                                rs.getString("periodo"),
                                rs.getBoolean("habilitado"),
                                rs.getObject("id_evaluacion") == null
                                        ? null
                                        : new AdminResponses.EvaluacionAlumno(
                                                rs.getLong("id_evaluacion"),
                                                rs.getString("estado"),
                                                rs.getInt("cerradas"),
                                                rs.getInt("total"))),
                sesion.idCuenta());
    }

    /**
     * Alta de alumno: sujeto (E18), su cuenta de Sujeto (usuario y contraseña = carné) y la
     * asignación a los profesionales del sistema.
     */
    @Transactional
    public AdminResponses.Creado crearAlumno(AdminRequests.CrearAlumno s) {
        auth.exigirPermiso(MatrizPermisos.SUJETO_CREAR);
        String carne = s.identificadorInstitucional().trim();
        if (cuenta("select count(*) from sujeto where codigo_institucional=?", carne) > 0
                || cuenta("select count(*) from cuenta where lower(correo)=lower(?)", carne) > 0)
            throw Errores.conflicto("SUJETO_DUPLICADO", "Ya existe ese carné.");
        long idSujeto =
                jdbc.queryForObject(
                        "insert into sujeto(codigo_institucional,nombres,apellidos) values (?,?,?) returning id_sujeto",
                        Long.class,
                        carne,
                        s.nombres().trim(),
                        s.apellidos().trim());
        long idCuenta =
                jdbc.queryForObject(
                        "insert into cuenta(correo,resumen_contrasena,nombres,apellidos,estado) values (?,?,?,?,'ACTIVA') returning id_cuenta",
                        Long.class,
                        carne,
                        hash.crear(carne.toCharArray()),
                        s.nombres().trim(),
                        s.apellidos().trim());
        jdbc.update("insert into cuenta_rol(id_cuenta,rol) values (?,'SUJETO')", idCuenta);
        jdbc.update("insert into cuenta_sujeto_asignado(id_cuenta,id_sujeto) values (?,?)", idCuenta, idSujeto);
        jdbc.update(
                """
                insert into cuenta_sujeto_asignado(id_cuenta,id_sujeto)
                select distinct id_cuenta,? from cuenta_rol where rol in ('PSICOLOGO','COORDINADOR','ACADEMICO')
                on conflict do nothing
                """,
                idSujeto);
        return new AdminResponses.Creado(idSujeto);
    }

    @Transactional
    public void acceso(long idSujeto, boolean habilitado) {
        auth.exigirPermiso(MatrizPermisos.SUJETO_CREAR);
        int cambiadas =
                jdbc.update(
                        """
                        update cuenta set estado=? where id_cuenta in (
                          select a.id_cuenta from cuenta_sujeto_asignado a
                          join cuenta_rol r on r.id_cuenta=a.id_cuenta and r.rol='SUJETO'
                          where a.id_sujeto=?)
                        """,
                        habilitado ? "ACTIVA" : "INHABILITADA",
                        idSujeto);
        if (cambiadas == 0)
            throw Errores.noEncontrado("SIN_CUENTA", "El alumno no tiene una cuenta para iniciar sesión.");
    }

    @Transactional
    public void eliminarAlumno(long idSujeto) {
        auth.exigirPermiso(MatrizPermisos.SUJETO_CREAR);
        if (cuenta("select count(*) from evaluacion where id_sujeto=?", idSujeto) > 0)
            throw Errores.conflicto(
                    "SUJETO_CON_EVALUACIONES", "No se puede quitar: ya tiene evaluaciones registradas.");
        List<Long> cuentas =
                jdbc.queryForList(
                        """
                        select a.id_cuenta from cuenta_sujeto_asignado a join cuenta_rol r
                          on r.id_cuenta=a.id_cuenta and r.rol='SUJETO' where a.id_sujeto=?
                          and not exists (select 1 from cuenta_rol o where o.id_cuenta=a.id_cuenta and o.rol<>'SUJETO')
                        """,
                        Long.class,
                        idSujeto);
        jdbc.update("delete from cuenta_sujeto_asignado where id_sujeto=?", idSujeto);
        for (Long c : cuentas) {
            jdbc.update("delete from sesion where id_cuenta=?", c);
            jdbc.update("delete from recuperacion_cuenta where id_cuenta=?", c);
            jdbc.update("delete from cuenta_sujeto_asignado where id_cuenta=?", c);
            jdbc.update("delete from cuenta_rol where id_cuenta=?", c);
            jdbc.update("delete from cuenta where id_cuenta=?", c);
        }
        jdbc.update("delete from sujeto where id_sujeto=?", idSujeto);
    }

    /* ======================= Apoyo ======================= */

    private Long claveDe(long idVersion) {
        var filas =
                jdbc.queryForList(
                        "select id_clave from version_clave_bfa where id_version_formulario=? order by (estado='APROBADA') desc,id_clave desc limit 1",
                        Long.class,
                        idVersion);
        return filas.isEmpty() ? null : filas.get(0);
    }

    private long claveBorrador(long idVersion) {
        var filas =
                jdbc.queryForList(
                        "select id_clave from version_clave_bfa where id_version_formulario=? and estado='BORRADOR' order by id_clave desc limit 1",
                        Long.class,
                        idVersion);
        if (!filas.isEmpty()) return filas.get(0);
        int n = cuenta("select count(*) from version_clave_bfa where id_version_formulario=?", idVersion) + 1;
        return jdbc.queryForObject(
                "insert into version_clave_bfa(id_version_formulario,version,estado,referencia_fuente) values (?,?,'BORRADOR','Panel de administración') returning id_clave",
                Long.class,
                idVersion,
                String.valueOf(n));
    }

    private void exigirBorrador(long idVersion) {
        String estado =
                jdbc.queryForObject(
                        "select estado from version_formulario where id_version_formulario=?", String.class, idVersion);
        if (!"BORRADOR".equals(estado))
            throw Errores.conflicto(
                    "VERSION_NO_EDITABLE", "Esta versión no está en borrador. Abre una versión nueva para editarla.");
    }

    private long versionDeConfiguracion(long idConfig) {
        var filas =
                jdbc.queryForList(
                        "select id_version_formulario from configuracion_subprueba where id_configuracion_subprueba=?",
                        Long.class,
                        idConfig);
        if (filas.isEmpty()) throw Errores.noEncontrado("SUBPRUEBA_NO_ENCONTRADA", "La subprueba no existe.");
        return filas.get(0);
    }

    private long versionDePregunta(long idPregunta) {
        var filas =
                jdbc.queryForList(
                        "select c.id_version_formulario from pregunta p join configuracion_subprueba c using(id_configuracion_subprueba) where p.id_pregunta=?",
                        Long.class,
                        idPregunta);
        if (filas.isEmpty()) throw Errores.noEncontrado("PREGUNTA_NO_ENCONTRADA", "La pregunta no existe.");
        return filas.get(0);
    }

    private int cuenta(String sql, Object... args) {
        Integer n = jdbc.queryForObject(sql, Integer.class, args);
        return n == null ? 0 : n;
    }
}
