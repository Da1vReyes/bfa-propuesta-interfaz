package com.universidad.tests.config.demo;

import com.universidad.tests.application.service.propuesta.CalificacionBfaService;
import com.universidad.tests.domain.port.HashContrasenasPort;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Datos FICTICIOS de la propuesta BFA (perfil {@code propuesta}): cuentas {@code user}/{@code user}
 * (Sujeto y Psicólogo) y {@code admin}/{@code admin} (Coordinador), el BFA con 2 preguntas
 * inventadas por subprueba, su clave, regla, escalas y un baremo de ejemplo, el test Weill en
 * borrador y seis alumnos con evaluaciones en distintos estados. Ningún ítem es del BFA real.
 * Solo carga si todavía no existe el test BFA.
 */
@Component
@Profile("propuesta")
public class DatosPropuestaBfaRunner implements ApplicationRunner {
    private static final Logger LOG = LoggerFactory.getLogger(DatosPropuestaBfaRunner.class);
    private static final String FIG = "/material/bfa-espacial/";

    private final JdbcTemplate jdbc;
    private final HashContrasenasPort hash;
    private final CalificacionBfaService calificacion;
    private final TransactionTemplate tx;

    public DatosPropuestaBfaRunner(
            JdbcTemplate jdbc,
            HashContrasenasPort hash,
            CalificacionBfaService calificacion,
            TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.hash = hash;
        this.calificacion = calificacion;
        this.tx = tx;
    }

    record Item(String enunciado, String recurso, List<String> opciones, List<String> figuras, String clave) {
        static Item texto(String enunciado, String clave, String... opciones) {
            return new Item(enunciado, null, List.of(opciones), null, clave);
        }

        static Item figura(String kk, String clave, int... archivos) {
            List<String> figuras = new ArrayList<>();
            List<String> letras = new ArrayList<>();
            for (int i = 0; i < archivos.length; i++) {
                figuras.add(FIG + kk + "-alternativa-" + archivos[i] + ".jpg");
                letras.add(String.valueOf((char) ('A' + i)));
            }
            return new Item(
                    "Elige la figura que es el modelo girado, sin darle vuelta.",
                    FIG + kk + "-modelo.jpg",
                    letras,
                    figuras,
                    clave);
        }
    }

    record Sub(String codigo, String nombre, String factor, int tiempo, String instrucciones, String practica, List<Item> items) {}

    static final List<Sub> SUBPRUEBAS =
            List.of(
                    new Sub("VOC1", "Vocabulario - Forma A", "VOC1", 300,
                            "Verás una palabra en mayúsculas. Elige la que significa lo mismo.", null,
                            List.of(Item.texto("ALEGRE", "A", "Contento", "Lento", "Alto", "Frío", "Viejo"),
                                    Item.texto("RÁPIDO", "B", "Pesado", "Veloz", "Callado", "Oscuro", "Lejano"))),
                    new Sub("VOC2", "Vocabulario - Forma B", "VOC2", 360,
                            "Elige la palabra que significa lo contrario.", null,
                            List.of(Item.texto("Lo contrario de ANTIGUO", "A", "Moderno", "Viejo", "Gastado", "Usado", "Lento"),
                                    Item.texto("Lo contrario de ABUNDANTE", "B", "Mucho", "Escaso", "Grande", "Lleno", "Rico"))),
                    new Sub("S1", "Espacial - Figuras Idénticas", "S1", 180,
                            "Verás una figura modelo. Elige la que es la misma figura, solo que girada.", null,
                            List.of(Item.figura("01", "B", 2, 1, 4, 5), Item.figura("02", "C", 4, 5, 1, 2))),
                    new Sub("S2", "Espacial - Desplazamiento", "S2", 300,
                            "Elige la figura que resulta de mover el modelo sin voltearlo.", null,
                            List.of(Item.figura("05", "A", 1, 2, 4, 5), Item.figura("06", "B", 4, 1, 2, 5))),
                    new Sub("S1b", "Espacial - Ladrillos-Cubos", "S1", 210,
                            "Elige la figura que es igual al modelo.", null,
                            List.of(Item.figura("09", "B", 3, 1, 2, 4, 5), Item.figura("10", "E", 2, 3, 4, 5, 1))),
                    new Sub("R1", "Razonamiento - Forma A", "R1", 600,
                            "Cada serie sigue una regla. Descúbrela y elige el término que falta.",
                            "[{\"numero\":1,\"enunciado\":\"1, 2, 3, 4, ___\",\"opciones\":[{\"letra\":\"A\",\"texto\":\"5\"},{\"letra\":\"B\",\"texto\":\"6\"},{\"letra\":\"C\",\"texto\":\"7\"},{\"letra\":\"D\",\"texto\":\"8\"}],\"retroalimentacion\":\"Es la A: cada término suma uno al anterior.\"}]",
                            List.of(Item.texto("3, 6, 9, 12, ___", "C", "13", "14", "15", "16"),
                                    Item.texto("2, 4, 8, 16, ___", "C", "18", "24", "32", "64"))),
                    new Sub("R2", "Razonamiento - Forma B", "R2", 720,
                            "Completa la relación: la segunda pareja se parece a la primera.", null,
                            List.of(Item.texto("Lápiz es a escribir como tijera es a ___", "B", "papel", "cortar", "metal", "mano"),
                                    Item.texto("frío : calor :: noche : ___", "B", "luna", "día", "sueño", "tarde"))),
                    new Sub("CV", "Comprensión Verbal", "CV", 900,
                            "Lee la frase con calma y elige lo que quiere decir.", null,
                            List.of(Item.texto("Más vale llegar tarde que nunca.", "A",
                                            "Es mejor hacer algo con retraso que no hacerlo.",
                                            "Llegar tarde siempre está bien.", "Nunca hay que llegar tarde."),
                                    Item.texto("No todo lo que brilla es oro.", "B",
                                            "El oro es lo único que brilla.",
                                            "Lo que parece valioso no siempre lo es.",
                                            "Las cosas brillantes son baratas."))),
                    new Sub("N1-A", "Numérico - Sumas", "N1", 240,
                            "Mira cada suma y di si el resultado es correcto o no. Ve rápido.",
                            "[{\"numero\":1,\"enunciado\":\"2 + 2 = 5\",\"opciones\":[{\"letra\":\"A\",\"texto\":\"Correcta\"},{\"letra\":\"B\",\"texto\":\"Incorrecta\"}],\"retroalimentacion\":\"Es la B: 2 + 2 es 4.\"}]",
                            List.of(Item.texto("12 + 7 = 19", "A", "Correcta", "Incorrecta"),
                                    Item.texto("25 + 8 = 32", "B", "Correcta", "Incorrecta"))),
                    new Sub("N1-B", "Numérico - Multiplicaciones", "N1", 240,
                            "Mira cada multiplicación y di si el resultado es correcto o no.", null,
                            List.of(Item.texto("6 × 7 = 42", "A", "Correcta", "Incorrecta"),
                                    Item.texto("8 × 9 = 63", "B", "Correcta", "Incorrecta"))),
                    new Sub("N2-A", "Numérico - Operaciones", "N2", 360,
                            "Resuelve la operación y elige el resultado.", null,
                            List.of(Item.texto("24 ÷ 4 + 2", "B", "6", "8", "10", "12"),
                                    Item.texto("3 × 5 − 4", "B", "9", "11", "13", "19"))),
                    new Sub("N2-B", "Numérico - Problemas", "N2", 600,
                            "Lee el problema y elige la respuesta.", null,
                            List.of(Item.texto("Ana compra 3 cuadernos de C$25. ¿Cuánto paga?", "C", "C$50", "C$65", "C$75", "C$85"),
                                    Item.texto("Un bus sale a las 8:15 y tarda 45 minutos. ¿A qué hora llega?", "B", "8:45", "9:00", "9:15", "9:30"))),
                    new Sub("FV", "Fluidez Verbal", "FV", 300,
                            "Escribe todas las palabras que puedas que empiecen con la letra que te toque.", null,
                            List.of()));

    static final String[][] ESCALAS = {
        {"VOC1", "Vocabulario 1"}, {"VOC2", "Vocabulario 2"}, {"VOCT", "Vocabulario total"},
        {"CV", "Comprensión Verbal"}, {"FV", "Fluidez Verbal"}, {"S1", "Espacial perceptivo"},
        {"S2", "Visualización espacial"}, {"ST", "Total espacial"}, {"R1", "Razonamiento 1"},
        {"R2", "Razonamiento 2"}, {"RT", "Razonamiento total"}, {"N1", "Numérico 1"},
        {"N2", "Numérico 2"}, {"NT", "Numérico total"}, {"EIV", "Eficiencia Intelectual Verbal"},
        {"EIC", "Eficiencia Intelectual Científica"}, {"EIG", "Eficiencia Intelectual Global"},
        {"AE", "Aptitud Escolar"}
    };

    /** Puntaje máximo de cada factor con 2 preguntas por subprueba (FV hasta 75 palabras). */
    static final Object[][] MAXIMOS = {
        {"VOC1", 2}, {"VOC2", 2}, {"VOCT", 4}, {"CV", 2}, {"FV", 30}, {"S1", 4}, {"S2", 2},
        {"ST", 6}, {"R1", 2}, {"R2", 2}, {"RT", 4}, {"N1", 4}, {"N2", 4}, {"NT", 8},
        {"EIV", 38}, {"EIC", 22}, {"EIG", 60}, {"AE", 14}
    };

    @Override
    public void run(ApplicationArguments args) {
        Integer hay = jdbc.queryForObject("select count(*) from test where codigo='BFA'", Integer.class);
        if (hay != null && hay > 0) {
            LOG.info("Datos de la propuesta BFA: ya cargados");
            return;
        }
        try {
            long[] ids = tx.execute(s -> cargarCatalogoYPersonas());
            tx.executeWithoutResult(s -> completarEvaluacionTerminada(ids[0], ids[1]));
            LOG.info("Datos de la propuesta BFA cargados. Cuentas: user/user y admin/admin");
        } catch (RuntimeException e) {
            LOG.warn("No se pudieron cargar los datos de la propuesta BFA", e);
        }
    }

    /** Devuelve {id de la evaluación terminada de Ana, id de la cuenta user}. */
    private long[] cargarCatalogoYPersonas() {
        // ---- Cuentas ----
        long user = cuenta("user", "user", "Usuario", "Demo", "ACTIVA", "SUJETO", "PSICOLOGO");
        long admin = cuenta("admin", "admin", "Admin", "Demo", "ACTIVA", "COORDINADOR");
        long periodo =
                jdbc.queryForObject(
                        "insert into periodo(codigo,nombre,fecha_inicio,fecha_fin) values ('2026-1','Primer periodo 2026',date '2026-01-01',date '2026-12-31') returning id_periodo",
                        Long.class);

        // ---- BFA ----
        long test =
                jdbc.queryForObject(
                        "insert into test(codigo,nombre,descripcion) values ('BFA','Batería Factorial de Aptitudes','Datos ficticios de la propuesta') returning id_test",
                        Long.class);
        long version =
                jdbc.queryForObject(
                        "insert into version_formulario(id_test,codigo_version,descripcion,fuente_ref) values (?,'1','Versión de la propuesta con ítems ficticios','propuesta/datos-ficticios') returning id_version_formulario",
                        Long.class,
                        test);
        long clave =
                jdbc.queryForObject(
                        "insert into version_clave_bfa(id_version_formulario,version,estado,referencia_fuente,evidencia_aprobacion) values (?,'1','BORRADOR','propuesta/datos-ficticios',null) returning id_clave",
                        Long.class,
                        version);
        int orden = 1;
        for (Sub s : SUBPRUEBAS) {
            boolean fv = s.items().isEmpty();
            long sub =
                    jdbc.queryForObject(
                            "insert into subprueba(id_test,codigo,nombre,factor) values (?,?,?,?) returning id_subprueba",
                            Long.class,
                            test,
                            s.codigo(),
                            s.nombre(),
                            s.factor());
            long config =
                    jdbc.queryForObject(
                            "insert into configuracion_subprueba(id_version_formulario,id_subprueba,orden_aplicacion,tiempo_limite_segundos,tipo_respuesta,instrucciones_ref,practica_ref,maximo_entradas,opciones_esperadas) values (?,?,?,?,?,?,?,?,?) returning id_configuracion_subprueba",
                            Long.class,
                            version,
                            sub,
                            orden++,
                            s.tiempo(),
                            fv ? "TEXTO_LIBRE" : "SELECCION",
                            s.instrucciones(),
                            s.practica(),
                            fv ? 75 : null,
                            fv ? null : s.items().get(0).opciones().size());
            if (fv) {
                // La publicación del equipo exige al menos una pregunta por subprueba.
                jdbc.update(
                        "insert into pregunta(id_configuracion_subprueba,numero_visible,orden_presentacion,enunciado) values (?,1,1,?)",
                        config,
                        s.instrucciones());
                continue;
            }
            int n = 1;
            for (Item item : s.items()) {
                long pregunta =
                        jdbc.queryForObject(
                                "insert into pregunta(id_configuracion_subprueba,numero_visible,orden_presentacion,enunciado,recurso_ref) values (?,?,?,?,?) returning id_pregunta",
                                Long.class,
                                config,
                                n,
                                n,
                                item.enunciado(),
                                item.recurso());
                n++;
                for (int i = 0; i < item.opciones().size(); i++) {
                    String letra = String.valueOf((char) ('A' + i));
                    long opcion =
                            jdbc.queryForObject(
                                    "insert into opcion_respuesta(id_pregunta,codigo,orden_presentacion,texto,recurso_ref) values (?,?,?,?,?) returning id_opcion",
                                    Long.class,
                                    pregunta,
                                    letra,
                                    i + 1,
                                    item.opciones().get(i),
                                    item.figuras() == null ? null : item.figuras().get(i));
                    if (letra.equals(item.clave()))
                        jdbc.update(
                                "insert into entrada_clave_bfa(id_clave,id_pregunta,id_opcion_correcta) values (?,?,?)",
                                clave,
                                pregunta,
                                opcion);
                }
            }
        }
        jdbc.update(
                "update version_clave_bfa set estado='APROBADA',evidencia_aprobacion='Clave ficticia de la propuesta' where id_clave=?",
                clave);
        jdbc.update(
                "update version_formulario set estado='PUBLICADA',publicada_en=statement_timestamp(),evidencia_validacion='Datos ficticios de la propuesta' where id_version_formulario=?",
                version);
        jdbc.update(
                "insert into regla_calificacion(id_version_formulario,version,estado,referencia_especificacion,evidencia_aprobacion) values (?,'propuesta-1','APROBADA','Documento BFA §2.5 · regla de la propuesta','Regla ficticia de la propuesta')",
                version);
        for (String[] e : ESCALAS)
            jdbc.update("insert into escala(id_test,codigo,nombre) values (?,?,?)", test, e[0], e[1]);
        long baremo =
                jdbc.queryForObject(
                        "insert into baremo_bfa(nombre,version,anio_norma,poblacion_referencia,referencia_fuente) values ('Baremo de ejemplo','1',2026,'Ficticia','propuesta/datos-ficticios') returning id_baremo",
                        Long.class);
        for (Object[] m : MAXIMOS) rangos(baremo, (String) m[0], (Integer) m[1]);
        jdbc.update(
                "insert into asignacion_baremo_bfa(id_baremo,id_version_formulario,version_reglas,estado,evidencia_aprobacion) values (?,?,'propuesta-1','APROBADO','Baremo ficticio de la propuesta')",
                baremo,
                version);

        // ---- Weill en borrador ----
        long weill =
                jdbc.queryForObject(
                        "insert into test(codigo,nombre) values ('WEILL','Test de inteligencia de Weill') returning id_test",
                        Long.class);
        long w1 =
                jdbc.queryForObject(
                        "insert into subprueba(id_test,codigo,nombre) values (?,'W1','Weill') returning id_subprueba",
                        Long.class,
                        weill);
        long vw =
                jdbc.queryForObject(
                        "insert into version_formulario(id_test,codigo_version,fuente_ref) values (?,'1','propuesta/datos-ficticios') returning id_version_formulario",
                        Long.class,
                        weill);
        jdbc.update(
                "insert into configuracion_subprueba(id_version_formulario,id_subprueba,orden_aplicacion,tiempo_limite_segundos,tipo_respuesta,instrucciones_ref,opciones_esperadas) values (?,?,1,1200,'SELECCION','Elige la figura que completa la serie.',6)",
                vw,
                w1);

        // ---- Alumnos (personas ficticias) ----
        long demo = alumno("2026-1000", "Usuario", "Demo", true, user);
        long ana = alumno("2026-1001", "Ana", "Ejemplo", true);
        long luis = alumno("2026-1002", "Luis", "Ejemplo", true);
        long maria = alumno("2026-1003", "María", "Ejemplo", true);
        alumno("2026-1004", "Carlos", "Ejemplo", true);
        alumno("2026-1005", "Sofía", "Ejemplo", true);
        alumno("2026-1006", "Diego", "Ejemplo", false);
        // El coordinador ve a todos; el psicólogo de la demo, a la persona demo y a Ana.
        jdbc.update("insert into cuenta_sujeto_asignado(id_cuenta,id_sujeto) select ?,id_sujeto from sujeto", admin);
        jdbc.update("insert into cuenta_sujeto_asignado(id_cuenta,id_sujeto) values (?,?) on conflict do nothing", user, ana);

        evaluacion(demo, test, version, periodo, 0, false);
        long terminada = evaluacion(ana, test, version, periodo, SUBPRUEBAS.size(), true);
        evaluacion(luis, test, version, periodo, 3, false);
        evaluacion(maria, test, version, periodo, 7, false);
        return new long[] {terminada, user};
    }

    /** Ana: resultado calculado, palabras de FV revisadas y revisión publicada. */
    private void completarEvaluacionTerminada(long evaluacion, long psicologo) {
        calificacion.calcular(evaluacion, "Cálculo inicial al finalizar", null, false);
        jdbc.update(
                """
                update revision_palabra_fv set decision='VALIDA',origen_decision='PROFESIONAL',id_cuenta=?
                where decision='PENDIENTE' and id_revision_resultado=(
                  select v.id_revision_resultado from revision_resultado v join resultado r using(id_resultado)
                  where r.id_evaluacion=? order by v.numero_revision desc limit 1)
                """,
                psicologo,
                evaluacion);
        var revision = calificacion.calcular(evaluacion, "Revisión de Fluidez Verbal", psicologo, true);
        jdbc.update(
                "update resultado set referencia_revision_vigente=?,estado='DISPONIBLE' where id_resultado=?",
                revision.idRevision(),
                revision.idResultado());
    }

    private long cuenta(String usuario, String clave, String nombres, String apellidos, String estado, String... roles) {
        long id =
                jdbc.queryForObject(
                        "insert into cuenta(correo,resumen_contrasena,nombres,apellidos,estado) values (?,?,?,?,?) returning id_cuenta",
                        Long.class,
                        usuario,
                        hash.crear(clave.toCharArray()),
                        nombres,
                        apellidos,
                        estado);
        for (String rol : roles) jdbc.update("insert into cuenta_rol(id_cuenta,rol) values (?,?)", id, rol);
        return id;
    }

    /** Sujeto con su cuenta de Sujeto (usuario y contraseña = carné), salvo que ya tenga una. */
    private long alumno(String carne, String nombres, String apellidos, boolean activa, long... cuentaExistente) {
        long sujeto =
                jdbc.queryForObject(
                        "insert into sujeto(codigo_institucional,nombres,apellidos,fecha_nacimiento) values (?,?,?,date '2005-06-15') returning id_sujeto",
                        Long.class,
                        carne,
                        nombres,
                        apellidos);
        long cuenta =
                cuentaExistente.length > 0
                        ? cuentaExistente[0]
                        : cuenta(carne, carne, nombres, apellidos, activa ? "ACTIVA" : "INHABILITADA", "SUJETO");
        jdbc.update("insert into cuenta_sujeto_asignado(id_cuenta,id_sujeto) values (?,?)", cuenta, sujeto);
        return sujeto;
    }

    /**
     * Evaluación como la dejaría E3: una fila por subprueba. Las primeras {@code cerradas} quedan
     * respondidas y cerradas (con aciertos y errores repartidos); con {@code finalizada} se cierra.
     */
    private long evaluacion(long sujeto, long test, long version, long periodo, int cerradas, boolean finalizada) {
        long id =
                jdbc.queryForObject(
                        "insert into evaluacion(id_sujeto,id_periodo,id_test,id_version_formulario,estado,fecha_inicio,fecha_fin) values (?,?,?,?,?,statement_timestamp()-interval '2 hours',?) returning id_evaluacion",
                        Long.class,
                        sujeto,
                        periodo,
                        test,
                        version,
                        finalizada ? "FINALIZADA" : "EN_CURSO",
                        finalizada ? java.sql.Timestamp.from(java.time.Instant.now().minusSeconds(600)) : null);
        var configs =
                jdbc.queryForList(
                        """
                        select c.id_configuracion_subprueba,s.codigo,s.nombre,c.orden_aplicacion,c.tiempo_limite_segundos,c.instrucciones_ref
                        from configuracion_subprueba c join subprueba s using(id_subprueba)
                        where c.id_version_formulario=? order by c.orden_aplicacion
                        """,
                        version);
        int i = 0;
        for (var c : configs) {
            boolean cerrada = i < cerradas;
            String codigo = (String) c.get("codigo");
            int tiempo = ((Number) c.get("tiempo_limite_segundos")).intValue();
            long minutosAtras = 110 - i * 8L;
            jdbc.update(
                    """
                    insert into evaluacion_subprueba(id_evaluacion,id_configuracion_subprueba,codigo,nombre,orden,duracion_segundos,estado,instrucciones,
                      permitir_retroceso,fecha_inicio,fecha_fin_limite,fecha_cierre,letra_inicial)
                    values (?,?,?,?,?,?,?,?,?,
                      case when ? then statement_timestamp()-make_interval(mins=>?::int) end,
                      case when ? then statement_timestamp()-make_interval(mins=>?::int)+make_interval(secs=>?::int) end,
                      case when ? then statement_timestamp()-make_interval(mins=>?::int)+make_interval(secs=>?::int) end,
                      ?)
                    """,
                    id,
                    c.get("id_configuracion_subprueba"),
                    codigo,
                    c.get("nombre"),
                    c.get("orden_aplicacion"),
                    tiempo,
                    cerrada ? "CERRADA" : "PENDIENTE",
                    c.get("instrucciones_ref"),
                    !codigo.startsWith("N1"),
                    cerrada, minutosAtras,
                    cerrada, minutosAtras, tiempo,
                    cerrada, minutosAtras, tiempo,
                    "FV".equals(codigo) ? "M" : null);
            if (cerrada) responder(id, codigo, ((Number) c.get("id_configuracion_subprueba")).longValue(), i);
            i++;
        }
        if (finalizada)
            jdbc.update("insert into resultado(id_evaluacion,estado) values (?,'PENDIENTE_VALIDACION')", id);
        return id;
    }

    /** Respuestas ficticias: casi todas correctas, una de cada tres equivocada. */
    private void responder(long evaluacion, String codigo, long config, int semilla) {
        if ("FV".equals(codigo)) {
            String[] palabras = {"mesa", "mano", "mar", "música", "montaña", "mesa", "luna", "miel", "mundo"};
            for (int i = 0; i < palabras.length; i++)
                jdbc.update(
                        "insert into respuesta_evaluacion(id_evaluacion,subprueba_codigo,valor_texto,orden_entrada) values (?,?,?,?)",
                        evaluacion,
                        codigo,
                        palabras[i],
                        i + 1);
            return;
        }
        var preguntas =
                jdbc.queryForList(
                        "select id_pregunta from pregunta where id_configuracion_subprueba=? order by orden_presentacion",
                        Long.class,
                        config);
        int n = 0;
        for (long pregunta : preguntas) {
            boolean acierta = (semilla + n++) % 3 != 2;
            Long opcion =
                    jdbc.queryForObject(
                            acierta
                                    ? "select k.id_opcion_correcta from entrada_clave_bfa k where k.id_pregunta=?"
                                    : "select o.id_opcion from opcion_respuesta o where o.id_pregunta=? and o.id_opcion not in (select id_opcion_correcta from entrada_clave_bfa) order by o.orden_presentacion limit 1",
                            Long.class,
                            pregunta);
            jdbc.update(
                    "insert into respuesta_evaluacion(id_evaluacion,subprueba_codigo,id_pregunta,id_opcion) values (?,?,?,?)",
                    evaluacion,
                    codigo,
                    pregunta,
                    opcion);
        }
    }

    /** Hasta 5 rangos contiguos de 0 al máximo, con percentiles fijos. */
    private void rangos(long baremo, String factor, int maximo) {
        int n = Math.min(5, maximo + 1);
        int[][] pcs = {{50}, {25, 75}, {10, 50, 90}, {10, 35, 65, 90}, {10, 30, 50, 70, 90}};
        for (int i = 0; i < n; i++) {
            int desde = i * (maximo + 1) / n;
            int hasta = (i + 1) * (maximo + 1) / n - 1;
            if (i == n - 1) hasta = 999;
            jdbc.update(
                    "insert into rango_baremo_bfa(id_baremo,id_factor,percentil,limite_inferior,limite_superior,estado_celda) values (?,?,?,?,?,'RANGO')",
                    baremo,
                    factor,
                    pcs[n - 1][i],
                    desde,
                    hasta);
        }
    }
}
