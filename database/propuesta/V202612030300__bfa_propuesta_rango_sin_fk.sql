-- Propuesta BFA: conversion_resultado_escala.id_rango queda sin FK física, como en la propuesta del
-- equipo (docs/modelo-datos/propuestas/comun_revisiones_resultado.sql: «FK de clave/baremo/rango
-- corresponden a sus módulos aún no integrados»). E9 verifica el rango contra el baremo asignado
-- antes de entregar cada percentil (ConsultaResultadosJdbcAdapter.verificarRangoBfa).
ALTER TABLE conversion_resultado_escala DROP CONSTRAINT conversion_resultado_escala_id_rango_fkey;
