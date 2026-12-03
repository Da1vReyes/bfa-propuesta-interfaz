package com.universidad.tests.application.service.propuesta;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Propuesta BFA: calcula una revisión del resultado de una evaluación finalizada (DOC-34).
 *
 * <p>Puntaje bruto de cada subprueba de selección = aciertos según la clave aprobada de la versión
 * aplicada. Fluidez Verbal cuenta las palabras válidas; mientras haya palabras sin revisar queda
 * PENDIENTE_VALIDACION. Los factores suman sus subpruebas ({@code subprueba.factor}), los totales y
 * compuestos siguen el Documento BFA §2.5, y el percentil sale de un rango exacto del baremo
 * asignado (nunca se interpola). Un valor que no se puede calcular queda nulo con estado y motivo.
 */
@Service
public class CalificacionBfaService {
    private static final Logger LOG = LoggerFactory.getLogger(CalificacionBfaService.class);
    static final String CODIGO_BFA = "BFA";
    static final String AUDIENCIA_SQL = "{PSICOLOGO,COORDINADOR}";

    /** Orden de lectura del perfil (UI-05) y fórmulas de totales y compuestos (§2.5). */
    static final List<String> ORDEN =
            List.of(
                    "VOC1", "VOC2", "VOCT", "CV", "FV", "S1", "S2", "ST", "R1", "R2", "RT", "N1",
                    "N2", "NT", "EIV", "EIC", "EIG", "AE");

    private static final Map<String, Map<String, Integer>> FORMULAS = new LinkedHashMap<>();

    static {
        FORMULAS.put("VOCT", Map.of("VOC1", 1, "VOC2", 1));
        FORMULAS.put("ST", Map.of("S1", 1, "S2", 1));
        FORMULAS.put("RT", Map.of("R1", 1, "R2", 1));
        FORMULAS.put("NT", Map.of("N1", 1, "N2", 1));
        FORMULAS.put("EIV", Map.of("CV", 2, "VOCT", 1, "FV", 1));
        FORMULAS.put("EIC", Map.of("RT", 2, "ST", 1, "NT", 1));
        FORMULAS.put("EIG", Map.of("EIV", 1, "EIC", 1));
        FORMULAS.put("AE", Map.of("RT", 2, "CV", 1, "VOCT", 1));
    }

    private final JdbcTemplate jdbc;

    public CalificacionBfaService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Valor de un factor o subprueba: puntaje, estado y motivo cuando falta. */
    record Valor(Integer puntaje, String estado, String motivo) {
        static Valor calculado(int puntaje) {
            return new Valor(puntaje, "CALCULADO", null);
        }

        boolean calculado() {
            return "CALCULADO".equals(estado);
        }
    }

    /** Revisión creada. */
    public record Revision(long idResultado, long idRevision, int numero, String estado) {}

    /** E8: primer cálculo tras finalizar. Nunca hace fallar el cierre de la evaluación. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void calcularTrasFinalizar(long idEvaluacion) {
        try {
            boolean esBfa =
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "select t.codigo=? from evaluacion e join test t using(id_test) where e.id_evaluacion=?",
                                    Boolean.class,
                                    CODIGO_BFA,
                                    idEvaluacion));
            Integer revisiones =
                    jdbc.queryForObject(
                            "select count(*) from revision_resultado v join resultado r using(id_resultado) where r.id_evaluacion=?",
                            Integer.class,
                            idEvaluacion);
            if (esBfa && revisiones == 0) calcular(idEvaluacion, "Cálculo inicial al finalizar", null, false);
        } catch (RuntimeException e) {
            LOG.warn("No se pudo calcular la evaluación {}: {}", idEvaluacion, e.getMessage());
        }
    }

    /**
     * Crea la siguiente revisión. Con {@code validar} y sin palabras pendientes queda VALIDADA por
     * {@code idCuenta}; si no, PENDIENTE (faltan palabras) o CALCULADA.
     */
    @Transactional
    public Revision calcular(long idEvaluacion, String motivo, Long idCuenta, boolean validar) {
        var ev =
                jdbc.queryForList(
                        "select e.estado,e.id_version_formulario,e.id_test,t.codigo from evaluacion e join test t using(id_test) where e.id_evaluacion=?",
                        idEvaluacion);
        if (ev.isEmpty()) throw Errores.noEncontrado("EVALUACION_NO_ENCONTRADA", "La evaluación no existe.");
        var fila = ev.get(0);
        if (!CODIGO_BFA.equals(fila.get("codigo")))
            throw Errores.regla("TEST_NO_BFA", "Solo se califican evaluaciones BFA.");
        if (!"FINALIZADA".equals(fila.get("estado")))
            throw Errores.conflicto("EVALUACION_EN_CURSO", "La evaluación todavía no termina.");
        long version = ((Number) fila.get("id_version_formulario")).longValue();
        long test = ((Number) fila.get("id_test")).longValue();

        jdbc.update(
                "insert into resultado(id_evaluacion,estado) values (?,'PENDIENTE_VALIDACION') on conflict(id_evaluacion) do nothing",
                idEvaluacion);
        long idResultado =
                jdbc.queryForObject(
                        "select id_resultado from resultado where id_evaluacion=?", Long.class, idEvaluacion);

        var reglas =
                jdbc.queryForList(
                        "select id_regla_calificacion,version from regla_calificacion where id_version_formulario=? and estado='APROBADA' order by id_regla_calificacion desc limit 1",
                        version);
        if (reglas.isEmpty())
            throw Errores.regla("INSUMOS_NO_APROBADOS", "La versión aplicada no tiene una regla de calificación aprobada.");
        long idRegla = ((Number) reglas.get(0).get("id_regla_calificacion")).longValue();
        String versionReglas = (String) reglas.get(0).get("version");
        Long idClave =
                unico(
                        "select id_clave from version_clave_bfa where id_version_formulario=? and estado='APROBADA' order by id_clave desc limit 1",
                        version);
        Long idBaremo =
                unico(
                        "select id_baremo from asignacion_baremo_bfa where id_version_formulario=? and version_reglas=? and estado='APROBADO' order by id_asignacion_baremo desc limit 1",
                        version,
                        versionReglas);
        Long anterior =
                unico(
                        "select id_revision_resultado from revision_resultado where id_resultado=? order by numero_revision desc limit 1",
                        idResultado);
        int numero =
                jdbc.queryForObject(
                        "select coalesce(max(numero_revision),0)+1 from revision_resultado where id_resultado=?",
                        Integer.class,
                        idResultado);
        long idRevision =
                jdbc.queryForObject(
                        "insert into revision_resultado(id_resultado,id_regla_calificacion,id_clave,id_baremo,numero_revision,estado_revision,motivo,audiencia) values (?,?,?,?,?,'PENDIENTE',?,?::text[]) returning id_revision_resultado",
                        Long.class,
                        idResultado,
                        idRegla,
                        idClave,
                        idBaremo,
                        numero,
                        motivo,
                        AUDIENCIA_SQL);

        // ---- Subpruebas ----
        Map<String, Valor> porFactor = new HashMap<>();
        Map<String, List<Valor>> componentes = new HashMap<>();
        boolean pendientes = false;
        var subpruebas =
                jdbc.queryForList(
                        """
                        select es.id_evaluacion_subprueba,es.codigo,es.id_configuracion_subprueba,es.letra_inicial,
                               s.factor,c.tipo_respuesta
                        from evaluacion_subprueba es
                        join configuracion_subprueba c using(id_configuracion_subprueba)
                        join subprueba s using(id_subprueba)
                        where es.id_evaluacion=? order by es.orden
                        """,
                        idEvaluacion);
        for (var s : subpruebas) {
            long idEs = ((Number) s.get("id_evaluacion_subprueba")).longValue();
            String codigo = (String) s.get("codigo");
            Valor valor;
            Integer aciertos = null, errores = null, omisiones = null, validas = null;
            if ("TEXTO_LIBRE".equals(s.get("tipo_respuesta"))) {
                var fv = fluidez(idEvaluacion, codigo, (String) s.get("letra_inicial"), anterior, idRevision);
                validas = fv[0];
                if (fv[1] > 0) {
                    pendientes = true;
                    valor = new Valor(null, "PENDIENTE_VALIDACION", "Faltan " + fv[1] + " palabras por revisar.");
                } else valor = Valor.calculado(fv[0]);
            } else if (idClave == null) {
                valor = new Valor(null, "NO_CALCULABLE", "La versión no tiene una clave aprobada.");
            } else {
                long config = ((Number) s.get("id_configuracion_subprueba")).longValue();
                int total = cuenta("select count(*) from pregunta where id_configuracion_subprueba=?", config);
                int respondidas =
                        cuenta(
                                "select count(*) from respuesta_evaluacion where id_evaluacion=? and subprueba_codigo=? and id_opcion is not null",
                                idEvaluacion,
                                codigo);
                aciertos =
                        cuenta(
                                """
                                select count(*) from respuesta_evaluacion r
                                join entrada_clave_bfa k on k.id_pregunta=r.id_pregunta and k.id_clave=?
                                where r.id_evaluacion=? and r.subprueba_codigo=? and r.id_opcion=k.id_opcion_correcta
                                """,
                                idClave,
                                idEvaluacion,
                                codigo);
                errores = respondidas - aciertos;
                omisiones = Math.max(0, total - respondidas);
                valor = Valor.calculado(aciertos);
            }
            jdbc.update(
                    "insert into puntaje_subprueba(id_revision_resultado,id_evaluacion_subprueba,puntaje_bruto,estado_calculo,aciertos,errores,omisiones,palabras_validas) values (?,?,?,?,?,?,?,?)",
                    idRevision,
                    idEs,
                    valor.puntaje(),
                    valor.estado(),
                    aciertos,
                    errores,
                    omisiones,
                    validas);
            String factor = s.get("factor") == null ? codigo : (String) s.get("factor");
            componentes.computeIfAbsent(factor, k -> new ArrayList<>()).add(valor);
        }
        componentes.forEach((factor, valores) -> porFactor.put(factor, sumar(valores)));

        // ---- Totales y compuestos ----
        FORMULAS.forEach(
                (codigo, formula) -> {
                    int suma = 0;
                    Valor peor = null;
                    for (var k : formula.keySet()) {
                        Valor v = porFactor.getOrDefault(k, noAplicada(k));
                        if (!v.calculado()) peor = peor(peor, v);
                        else suma += v.puntaje() * formula.get(k);
                    }
                    porFactor.put(
                            codigo,
                            peor == null
                                    ? Valor.calculado(suma)
                                    : new Valor(null, peor.estado(), "Depende de un componente sin calcular."));
                });

        // ---- Escalas y percentiles ----
        Map<String, Long> escalas = new HashMap<>();
        jdbc.query(
                "select codigo,id_escala from escala where id_test=?",
                rs -> {
                    escalas.put(rs.getString(1), rs.getLong(2));
                },
                test);
        int orden = 1;
        for (String codigo : ORDEN) {
            Long idEscala = escalas.get(codigo);
            if (idEscala == null) continue;
            Valor v = porFactor.getOrDefault(codigo, noAplicada(codigo));
            String normativo;
            String motivoFactor = v.motivo();
            Map<String, Object> rango = null;
            if (!v.calculado()) normativo = "NO_APLICA";
            else if (idBaremo == null) {
                normativo = "SIN_BAREMO_VALIDADO";
                motivoFactor = "No hay un baremo aprobado para esta versión.";
            } else {
                var rangos =
                        jdbc.queryForList(
                                "select id_rango,percentil from rango_baremo_bfa where id_baremo=? and id_factor=? and estado_celda='RANGO' and ? between limite_inferior and limite_superior",
                                idBaremo,
                                codigo,
                                v.puntaje());
                if (rangos.size() == 1) {
                    normativo = "CONVERTIDO";
                    rango = rangos.get(0);
                } else {
                    normativo = "SIN_COINCIDENCIA";
                    motivoFactor = "El puntaje no tiene un rango exacto en el baremo.";
                }
            }
            long idResultadoEscala =
                    jdbc.queryForObject(
                            "insert into resultado_escala(id_revision_resultado,id_escala,orden,puntaje_bruto,estado_calculo,estado_normativo,motivo) values (?,?,?,?,?,?,?) returning id_resultado_escala",
                            Long.class,
                            idRevision,
                            idEscala,
                            orden++,
                            v.puntaje(),
                            v.estado(),
                            normativo,
                            motivoFactor);
            if (rango != null)
                jdbc.update(
                        "insert into conversion_resultado_escala(id_resultado_escala,tipo_salida,puntaje_convertido,id_rango) values (?,'PERCENTIL',?,?)",
                        idResultadoEscala,
                        rango.get("percentil"),
                        rango.get("id_rango"));
        }

        String estado = pendientes ? "PENDIENTE" : validar ? "VALIDADA" : "CALCULADA";
        if ("VALIDADA".equals(estado))
            jdbc.update(
                    "update revision_resultado set estado_revision='VALIDADA',id_cuenta=?,fecha_revision=statement_timestamp() where id_revision_resultado=?",
                    idCuenta,
                    idRevision);
        else
            jdbc.update(
                    "update revision_resultado set estado_revision=? where id_revision_resultado=?",
                    estado,
                    idRevision);
        return new Revision(idResultado, idRevision, numero, estado);
    }

    /**
     * Copia las decisiones de la revisión anterior a la nueva. En la primera, anula de forma
     * automática las repetidas y las que no empiezan con la letra; el resto queda PENDIENTE.
     * Devuelve {válidas, pendientes}.
     */
    private int[] fluidez(long idEvaluacion, String codigo, String letra, Long anterior, long idRevision) {
        var palabras =
                jdbc.queryForList(
                        "select id_respuesta_evaluacion,valor_texto from respuesta_evaluacion where id_evaluacion=? and subprueba_codigo=? and id_pregunta is null order by orden_entrada",
                        idEvaluacion,
                        codigo);
        Map<Long, Map<String, Object>> previas = new HashMap<>();
        if (anterior != null)
            jdbc.queryForList(
                            "select id_respuesta_evaluacion,decision,motivo,origen_decision,id_cuenta from revision_palabra_fv where id_revision_resultado=?",
                            anterior)
                    .forEach(p -> previas.put(((Number) p.get("id_respuesta_evaluacion")).longValue(), p));
        Set<String> vistas = new HashSet<>();
        int validas = 0, pendientes = 0;
        for (var p : palabras) {
            long id = ((Number) p.get("id_respuesta_evaluacion")).longValue();
            String texto = ((String) p.get("valor_texto")).trim().toLowerCase(Locale.ROOT);
            String decision, motivo = null, origen = "AUTOMATICA";
            Long cuenta = null;
            var previa = previas.get(id);
            if (previa != null) {
                decision = (String) previa.get("decision");
                motivo = (String) previa.get("motivo");
                origen = (String) previa.get("origen_decision");
                cuenta = previa.get("id_cuenta") == null ? null : ((Number) previa.get("id_cuenta")).longValue();
            } else if (!vistas.add(texto)) {
                decision = "INVALIDA";
                motivo = "Repetida";
            } else if (letra != null && !texto.startsWith(letra.toLowerCase(Locale.ROOT))) {
                decision = "INVALIDA";
                motivo = "No empieza con la letra " + letra;
            } else decision = "PENDIENTE";
            jdbc.update(
                    "insert into revision_palabra_fv(id_revision_resultado,id_respuesta_evaluacion,decision,motivo,origen_decision,id_cuenta) values (?,?,?,?,?,?)",
                    idRevision,
                    id,
                    decision,
                    motivo,
                    origen,
                    cuenta);
            if ("VALIDA".equals(decision)) validas++;
            if ("PENDIENTE".equals(decision)) pendientes++;
        }
        return new int[] {validas, pendientes};
    }

    private static Valor sumar(List<Valor> valores) {
        int suma = 0;
        Valor peor = null;
        for (Valor v : valores) {
            if (!v.calculado()) peor = peor(peor, v);
            else suma += v.puntaje();
        }
        return peor == null ? Valor.calculado(suma) : peor;
    }

    /** NO_CALCULABLE pesa más que PENDIENTE_VALIDACION. */
    private static Valor peor(Valor actual, Valor nuevo) {
        if (actual == null) return nuevo;
        return "NO_CALCULABLE".equals(actual.estado()) ? actual : nuevo;
    }

    private static Valor noAplicada(String codigo) {
        return new Valor(null, "NO_CALCULABLE", "La subprueba " + codigo + " no se aplicó.");
    }

    private Long unico(String sql, Object... args) {
        var filas = jdbc.queryForList(sql, args);
        if (filas.isEmpty()) return null;
        Object v = filas.get(0).values().iterator().next();
        return v == null ? null : ((Number) v).longValue();
    }

    private int cuenta(String sql, Object... args) {
        Integer n = jdbc.queryForObject(sql, Integer.class, args);
        return n == null ? 0 : n;
    }
}
