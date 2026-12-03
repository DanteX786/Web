import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LogIn, LogOut, UserCheck, CalendarX, Clock, Ban, Paperclip, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { exportarExcel, subtituloExportacion } from '../../../shared/utils/excel';

import {
  asistenciaService, NOVEDADES, MAX_DIAS_NOVEDAD,
  type Asistencia, type EstadoAsistencia, type Marcacion, type TipoSalida,
} from '../services/asistenciaService';
import { mensajeError } from '../../../shared/utils/api';
import { urlArchivo, ACEPTA_ARCHIVOS, MAX_MB, errorArchivo } from '../../../shared/utils/archivos';
import {
  GOLD, SUCCESS, SUCCESS_BG, DANGER, DANGER_BG, WARNING, WARNING_BG, INFO, FONT,
  tema, estiloInput, fecha as formatoFecha, fechaHora, coincide, useAutoRefresco,
  Pill, TableShell, FilaMensaje, Modal, Field, ModuleHeader, Paginacion, ActionCircleBtn,
} from '../components/ui';

interface AsistenciaViewProps {
  dark?: boolean;
}

const POR_PAGINA = 8;

const dos = (n: number) => String(n).padStart(2, '0');
/** Fecha de hoy en el equipo del usuario (Colombia) como "YYYY-MM-DD". */
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };
/** Hora actual "HH:MM". */
const horaActual = () => { const d = new Date(); return `${dos(d.getHours())}:${dos(d.getMinutes())}`; };
/** ISO -> "HH:MM" (hora del equipo, Colombia). */
const hhmm = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return `${dos(d.getHours())}:${dos(d.getMinutes())}`; };
/** "YYYY-MM-DD" + n días */
const sumarDias = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };
/** Días entre dos fechas "YYYY-MM-DD", contando los dos extremos */
const diasEntre = (desde: string, hasta: string) => Math.round((new Date(`${hasta}T12:00:00`).getTime() - new Date(`${desde}T12:00:00`).getTime()) / 86400000) + 1;
/** Horarios que cuentan (los anulados se muestran pero no cuentan) */
const vigentes = (r: Asistencia) => r.marcaciones.filter((m) => !m.anulada);
/** 390 -> "6 h 30 min" */
const duracion = (min: number) => (min <= 0 ? '—' : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);

type Filtro = '' | 'en_taller' | EstadoAsistencia;

/** Cómo está el empleado ese día (para la columna Estado). */
const situacion = (r: Asistencia, esHoy: boolean): { texto: string; color: string; bg: string } => {
  if (r.estado === 'Permiso') return { texto: 'Permiso completo', color: WARNING, bg: WARNING_BG };
  if (r.estado === 'Incapacidad') return { texto: 'Incapacidad', color: INFO, bg: `${INFO}1F` };
  if (r.estado === 'Vacaciones') return { texto: 'Vacaciones', color: INFO, bg: `${INFO}1F` };
  if (r.estado === 'No presente') return { texto: 'No presente', color: DANGER, bg: DANGER_BG };
  const horas = vigentes(r);
  if (horas.length === 0) return { texto: 'Presente (sin horario)', color: SUCCESS, bg: SUCCESS_BG };
  if (horas.some((m) => m.sin_salida)) return { texto: 'Falta la salida', color: DANGER, bg: DANGER_BG };
  if (r.en_taller) return { texto: 'En el taller', color: SUCCESS, bg: SUCCESS_BG };
  const ultima = horas[horas.length - 1];
  if (esHoy && ultima.tipo_salida === 'Permiso') return { texto: 'Salió con permiso', color: WARNING, bg: WARNING_BG };
  return { texto: 'Jornada terminada', color: '#8A8A8A', bg: '#8A8A8A1F' };
};

/**
 * Asistencia diaria con hora de entrada y salida (solo el administrador).
 *  - Entrada: llega o vuelve al taller. Salida: fin de jornada o permiso (con motivo).
 *    Ej: 6:00 → 7:00 (permiso: cita médica) y 9:00 → 14:30.
 *  - Novedad: Permiso / Incapacidad / Vacaciones desde un día hasta otro (ej. incapacidad
 *    de 3 días), con foto o PDF de soporte opcional. Se registra una sola vez.
 *  - Los horarios no se editan ni se borran: si uno quedó mal se ANULA con el motivo.
 *  - Solo recibe tareas quien está EN EL TALLER ahora; solo reporta avance quien vino hoy.
 */
export const AsistenciaView: React.FC<AsistenciaViewProps> = ({ dark = false }) => {
  const t = tema(dark);

  const [dia, setDia] = useState(hoyLocal());
  const [registros, setRegistros] = useState<Asistencia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('');
  const [pagina, setPagina] = useState(1);
  const [procesando, setProcesando] = useState(false);

  // Ventanas
  const [entrada, setEntrada] = useState<{ r: Asistencia; hora: string } | null>(null);
  const [salida, setSalida] = useState<{ r: Asistencia; hora: string; tipo: TipoSalida; motivo: string } | null>(null);
  const [novedad, setNovedad] = useState<{ r: Asistencia; estado: EstadoAsistencia; hasta: string; observacion: string; archivo: File | null; errorArchivo: string | null } | null>(null);
  const [anular, setAnular] = useState<{ m: Marcacion; motivo: string } | null>(null);

  const esHoy = dia === hoyLocal();

  // ---------- Validación en tiempo real ----------
  // "Escribe la hora" solo aparece después de intentar guardar; lo demás se avisa mientras se escribe.
  const [intento, setIntento] = useState(false);
  useEffect(() => { setIntento(false); }, [Boolean(entrada), Boolean(salida), Boolean(novedad), Boolean(anular)]);
  const futura = (h: string) => esHoy && Boolean(h) && h > horaActual();
  const errHora = (h: string, nombre = 'la hora') => (!h ? (intento ? `Escribe ${nombre}.` : null)
    : futura(h) ? 'No puede ser una hora que todavía no ha pasado.' : null);
  const ultimaSalida = (r: Asistencia) => {
    const salidas = vigentes(r).filter((m) => m.hora_salida).map((m) => hhmm(m.hora_salida));
    return salidas.length ? salidas.sort()[salidas.length - 1] : '';
  };
  const errEntrada = entrada ? (errHora(entrada.hora, 'la hora de entrada')
    ?? (entrada.hora && ultimaSalida(entrada.r) && entrada.hora < ultimaSalida(entrada.r)
      ? `Debe ser después de su última salida (${ultimaSalida(entrada.r)}).` : null)) : null;
  const entradaAbierta = salida ? vigentes(salida.r).find((m) => !m.hora_salida) : undefined;
  const errSalida = salida ? (errHora(salida.hora, 'la hora de salida')
    ?? (salida.hora && entradaAbierta && salida.hora <= hhmm(entradaAbierta.hora_entrada)
      ? `Debe ser después de la entrada (${hhmm(entradaAbierta.hora_entrada)}).` : null)) : null;
  const errMotivoSalida = salida && salida.tipo === 'Permiso' && !salida.motivo.trim() && (intento || salida.motivo !== '')
    ? 'Escribe el motivo del permiso.' : null;
  const esNovedad = (e: EstadoAsistencia) => NOVEDADES.includes(e);
  const errHasta = novedad && esNovedad(novedad.estado) ? (!novedad.hasta ? 'Escribe hasta qué día va la novedad.'
    : novedad.hasta < dia ? 'No puede ser antes del día de inicio.'
    : diasEntre(dia, novedad.hasta) > MAX_DIAS_NOVEDAD ? `Máximo ${MAX_DIAS_NOVEDAD} días.` : null) : null;
  const errMotivoAnular = anular && (intento || anular.motivo !== '') && anular.motivo.trim().length < 5
    ? 'Escribe el motivo (mínimo 5 caracteres).' : null;

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      setRegistros(await asistenciaService.delDia(dia));
    } catch (e) {
      if (!silencioso) toast.error(mensajeError(e));
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, [dia]);

  useEffect(() => { cargar(); }, [cargar]);
  useAutoRefresco(() => cargar(true));

  const reemplazar = (a: Asistencia) => setRegistros((prev) => prev.map((r) => (r.id_asistencia === a.id_asistencia ? a : r)));

  /** Ejecuta una acción que devuelve la asistencia actualizada del empleado. */
  const ejecutar = async (accion: () => Promise<Asistencia>, ok: string, cerrar: () => void) => {
    setProcesando(true);
    try {
      reemplazar(await accion());
      toast.success(ok);
      cerrar();
    } catch (e) {
      toast.error(mensajeError(e), { duration: 8000 });
    } finally {
      setProcesando(false);
    }
  };

  // ---------- Acciones ----------
  const guardarEntrada = () => {
    if (!entrada) return;
    if (!entrada.hora || errEntrada) { setIntento(true); toast.error(errEntrada ?? 'Escribe la hora de entrada.'); return; }
    ejecutar(() => asistenciaService.entrada(entrada.r.id_asistencia, entrada.hora),
      `Entrada de ${entrada.r.empleado} registrada a las ${entrada.hora}.`, () => setEntrada(null));
  };

  const guardarSalida = () => {
    if (!salida) return;
    if (!salida.hora || errSalida) { setIntento(true); toast.error(errSalida ?? 'Escribe la hora de salida.'); return; }
    if (salida.tipo === 'Permiso' && !salida.motivo.trim()) { setIntento(true); toast.error('Escribe el motivo del permiso.'); return; }
    ejecutar(() => asistenciaService.salida(salida.r.id_asistencia, {
      hora: salida.hora, tipo_salida: salida.tipo, motivo: salida.tipo === 'Permiso' ? salida.motivo.trim() : null,
    }), salida.tipo === 'Permiso'
      ? `${salida.r.empleado} salió con permiso a las ${salida.hora}. Cuando vuelva, registra otra entrada.`
      : `Salida de ${salida.r.empleado} registrada a las ${salida.hora}.`, () => setSalida(null));
  };

  const guardarNovedad = () => {
    if (!novedad) return;
    if (novedad.errorArchivo) { toast.error(novedad.errorArchivo); return; }
    if (!esNovedad(novedad.estado)) {
      // Quitar la novedad (vuelve a No presente) o cambiar solo la observación
      ejecutar(() => asistenciaService.marcar(novedad.r.id_asistencia, novedad.estado, novedad.observacion.trim() || null),
        'Asistencia actualizada.', () => setNovedad(null));
      return;
    }
    if (errHasta) { setIntento(true); toast.error(errHasta); return; }
    const dias = diasEntre(dia, novedad.hasta);
    ejecutar(() => asistenciaService.registrarNovedad(novedad.r.id_asistencia, {
      estado: novedad.estado, hasta: novedad.hasta, observacion: novedad.observacion.trim() || null, archivo: novedad.archivo,
    }), `${novedad.estado} de ${novedad.r.empleado} registrado${dias > 1 ? ` por ${dias} días (hasta el ${formatoFecha(novedad.hasta)})` : ''}.`,
      () => setNovedad(null));
  };

  const elegirSoporte = (archivo: File | null) => {
    if (!novedad) return;
    setNovedad({ ...novedad, archivo, errorArchivo: archivo ? errorArchivo(archivo) : null });
  };

  const guardarAnulacion = () => {
    if (!anular) return;
    if (anular.motivo.trim().length < 5) { setIntento(true); toast.error('Escribe el motivo de la anulación (mínimo 5 caracteres).'); return; }
    ejecutar(() => asistenciaService.anularMarcacion(anular.m.id_marcacion, anular.motivo.trim()),
      `Horario de ${anular.m.empleado} anulado.`, () => setAnular(null));
  };

  /** Entrada de todos los que no han llegado, a la hora actual (sin ventana). */
  const darEntradaTodos = async () => {
    setProcesando(true);
    try {
      setRegistros(await asistenciaService.entradaTodos());
      toast.success(`Entrada registrada a las ${horaActual()} para ${sinLlegar} empleado(s).`);
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setProcesando(false);
    }
  };

  const abrirNovedad = (r: Asistencia) => setNovedad({
    r, estado: r.estado, hasta: r.novedad_hasta ?? dia, observacion: r.observacion ?? '', archivo: null, errorArchivo: null,
  });

  // ---------- Búsqueda, filtro y paginación ----------
  const filtrados = useMemo(() => registros
    .filter((r) => !filtro || (filtro === 'en_taller' ? r.en_taller : r.estado === filtro))
    .filter((r) => coincide(busqueda, [
      r.id_asistencia, r.empleado, r.identificacion, r.rol, r.estado, situacion(r, esHoy).texto, r.observacion,
      r.registrado_por_nombre, duracion(r.minutos_trabajados),
      r.marcaciones.map((m) => `${hhmm(m.hora_entrada)} ${hhmm(m.hora_salida)} ${m.tipo_salida ?? ''} ${m.motivo ?? ''} ${m.anulada ? `anulado ${m.motivo_anulacion}` : ''}`),
    ])), [registros, busqueda, filtro, esHoy]);

  useEffect(() => { setPagina(1); }, [busqueda, filtro, dia]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const visibles = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  // Si la página actual queda vacía (se borró o filtró), vuelve a la última con datos
  useEffect(() => { if (pagina > totalPaginas) setPagina(totalPaginas); }, [pagina, totalPaginas]);

  /** Exporta la asistencia del día elegido (con la búsqueda y el filtro aplicados). */
  const descargarExcel = () => exportarExcel({
    archivo: `asistencia_${dia}`, hoja: 'Asistencia', titulo: `Asistencia del ${dia.split('-').reverse().join('/')}`,
    subtitulo: subtituloExportacion(busqueda, filtrados.length),
    filas: filtrados,
    columnas: [
      { titulo: 'Fecha', valor: r => r.fecha, tipo: 'fecha' },
      { titulo: 'ID empleado', valor: r => r.id_empleado },
      { titulo: 'Empleado', valor: r => r.empleado },
      { titulo: 'Identificación', valor: r => r.identificacion },
      { titulo: 'Rol', valor: r => r.rol },
      { titulo: 'Estado', valor: r => r.estado },
      { titulo: 'Situación', valor: r => situacion(r, esHoy).texto },
      { titulo: 'Entradas y salidas', valor: r => r.marcaciones.map(m => `${hhmm(m.hora_entrada)} – ${m.hora_salida ? hhmm(m.hora_salida) : 'sin salida'}${m.tipo_salida ? ` (${m.tipo_salida})` : ''}${m.anulada ? ` [ANULADO: ${m.motivo_anulacion}]` : ''}`).join('\n'), ancho: 32 },
      { titulo: 'Novedad', valor: r => r.novedad_desde ? `${r.estado} del ${formatoFecha(r.novedad_desde)} al ${formatoFecha(r.novedad_hasta ?? r.novedad_desde)}` : '' , ancho: 28 },
      { titulo: 'Horas trabajadas', valor: r => Math.round(r.minutos_trabajados / 6) / 10, tipo: 'numero' },
      { titulo: 'Observación', valor: r => r.observacion, ancho: 32 },
      { titulo: 'Registrado por', valor: r => r.registrado_por_nombre },
    ],
  });
  const enTaller = registros.filter((r) => r.en_taller).length;
  const vinieron = registros.filter((r) => r.estado === 'Presente').length;
  const conNovedad = registros.filter((r) => ['Permiso', 'Incapacidad', 'Vacaciones'].includes(r.estado)).length;
  const sinLlegar = registros.filter((r) => r.estado === 'No presente').length;
  const novedadDia = (r: Asistencia) => ['Permiso', 'Incapacidad', 'Vacaciones'].includes(r.estado);

  return (
    <div style={{ backgroundColor: t.bg, color: t.fg, minHeight: '100vh', padding: 24, fontFamily: FONT }}>
      <ModuleHeader
        title="Asistencia"
        subtitle="Registra la hora de entrada y de salida. Solo quien está en el taller recibe tareas."
        search={busqueda}
        onSearch={setBusqueda}
        dark={dark}
        excel={{ onClick: descargarExcel, cantidad: filtrados.length }}
        extra={
          <>
            <input type="date" value={dia} max={hoyLocal()} onChange={(e) => setDia(e.target.value || hoyLocal())}
              style={estiloInput(dark, { width: 160, padding: '8px 10px' })} />
            <select value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)} style={estiloInput(dark, { width: 170, padding: '8px 10px' })}>
              <option value="">Todos</option>
              <option value="en_taller">En el taller</option>
              <option value="Presente">Vinieron</option>
              <option value="No presente">No presente</option>
              <option value="Permiso">Permiso</option>
              <option value="Incapacidad">Incapacidad</option>
              <option value="Vacaciones">Vacaciones</option>
            </select>
            {/* Registra la entrada a la hora actual de todos los que no han llegado hoy (sin ventana) */}
            <button onClick={darEntradaTodos} disabled={!esHoy || sinLlegar === 0 || procesando}
              title={!esHoy ? 'Solo para el día de hoy' : sinLlegar === 0 ? 'Todos ya tienen entrada o novedad' : `Registrar la entrada de ${sinLlegar} empleado(s) a las ${horaActual()}`}
              style={{
              background: SUCCESS, color: '#FFF', fontWeight: 700, fontSize: 13, borderRadius: 10, padding: '8px 14px', border: 'none',
              cursor: esHoy && sinLlegar && !procesando ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT,
              opacity: esHoy && sinLlegar && !procesando ? 1 : 0.5,
            }}>
              <UserCheck size={14} /> Entrada a todos
            </button>
          </>
        }
      />

      <div style={{ fontSize: 13, color: t.subtle, marginBottom: 12, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <span>{esHoy ? 'Hoy' : formatoFecha(dia)}:</span>
        {esHoy && <span><b style={{ color: SUCCESS }}>{enTaller}</b> en el taller ahora</span>}
        <span><b style={{ color: t.fg }}>{vinieron}</b> vinieron</span>
        <span><b style={{ color: DANGER }}>{sinLlegar}</b> no presentes</span>
        <span><b style={{ color: INFO }}>{conNovedad}</b> con novedad</span>
        {!esHoy && <span>Estás corrigiendo un día anterior: las tareas y el registro diario solo miran la asistencia de hoy.</span>}
      </div>

      <TableShell headers={['Empleado', 'Estado', 'Horario (entrada → salida)', 'Horas', 'Observación', 'Acciones']} dark={dark}>
        {cargando || visibles.length === 0 ? (
          <FilaMensaje colSpan={6} dark={dark} cargando={cargando}
            texto={registros.length === 0 ? 'No hay empleados activos.' : 'No hay registros con ese filtro.'} />
        ) : visibles.map((r) => {
          const s = situacion(r, esHoy);
          const abierto = vigentes(r).find((m) => !m.hora_salida);
          return (
            <tr key={r.id_asistencia} style={{ borderBottom: `1px solid ${t.border}` }}>
              <td style={{ padding: '12px 14px' }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{r.empleado}</div>
                <div style={{ fontSize: 11, color: t.subtle }}>{r.identificacion}{r.rol ? ` · ${r.rol}` : ''}</div>
              </td>
              <td style={{ padding: '12px 14px' }}><Pill texto={s.texto} color={s.color} bg={s.bg} /></td>
              <td style={{ padding: '12px 14px' }}>
                {novedadDia(r) && r.novedad_desde && (
                  <div style={{ fontSize: 12, color: t.subtle, marginBottom: r.marcaciones.length ? 6 : 0 }}>
                    {r.novedad_desde === r.novedad_hasta ? 'Completo' : `Del ${formatoFecha(r.novedad_desde)} al ${formatoFecha(r.novedad_hasta ?? r.novedad_desde)}`}
                    {r.soporte_url && (
                      <a href={urlArchivo(r.soporte_url) ?? '#'} target="_blank" rel="noreferrer"
                        style={{ marginLeft: 8, color: INFO, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}>
                        <Paperclip size={11} /> Soporte
                      </a>
                    )}
                  </div>
                )}
                {r.marcaciones.length === 0 ? (
                  !novedadDia(r) && <span style={{ fontSize: 12, color: t.subtle }}>Sin horas</span>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {r.marcaciones.map((m) => {
                      if (m.anulada) {
                        // Anulado: se ve tachado con el motivo (queda como constancia, no cuenta horas)
                        return (
                          <span key={m.id_marcacion} title={`Anulado${m.anulada_por_nombre ? ` por ${m.anulada_por_nombre}` : ''}${m.fecha_anulacion ? ` · ${fechaHora(m.fecha_anulacion)}` : ''}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', padding: '3px 10px', borderRadius: 999, fontSize: 12,
                              border: `1px dashed ${t.border}`, color: t.subtle, fontFamily: FONT }}>
                            <Ban size={11} />
                            <span style={{ textDecoration: 'line-through' }}>{hhmm(m.hora_entrada)} → {m.hora_salida ? hhmm(m.hora_salida) : 'sin salida'}</span>
                            <span>· anulado: {m.motivo_anulacion}</span>
                          </span>
                        );
                      }
                      const color = m.sin_salida ? DANGER : !m.hora_salida ? SUCCESS : m.tipo_salida === 'Permiso' ? WARNING : t.fg;
                      return (
                        <button key={m.id_marcacion} onClick={() => setAnular({ m, motivo: '' })} title="Anular este horario (si se registró mal)"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', padding: '3px 10px', borderRadius: 999, fontSize: 12,
                            border: `1px solid ${m.sin_salida ? DANGER : t.border}`, background: m.sin_salida ? `${DANGER}12` : 'transparent', color, cursor: 'pointer', fontFamily: FONT }}>
                          <Clock size={11} />
                          <b>{hhmm(m.hora_entrada)}</b> →{' '}
                          {m.hora_salida
                            ? <><b>{hhmm(m.hora_salida)}</b>{m.tipo_salida === 'Permiso' && <span>· permiso: {m.motivo}</span>}</>
                            : m.sin_salida ? <b>sin salida</b> : <b>en el taller</b>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </td>
              <td style={{ padding: '12px 14px', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{duracion(r.minutos_trabajados)}</td>
              <td style={{ padding: '12px 14px', fontSize: 12, color: r.observacion ? t.fg : t.subtle, maxWidth: 200 }}>
                {r.observacion ?? '—'}
                {r.registrado_por_nombre && <div style={{ fontSize: 10, color: t.subtle, marginTop: 2 }}>{r.registrado_por_nombre} · {fechaHora(r.fecha_registro)}</div>}
              </td>
              <td style={{ padding: '12px 14px' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <ActionCircleBtn variant="success" disabled={Boolean(abierto) || novedadDia(r)}
                    onClick={() => setEntrada({ r, hora: esHoy ? horaActual() : '' })}
                    title={abierto ? 'Ya está en el taller' : novedadDia(r) ? `Tiene ${r.estado}: quita la novedad primero` : vigentes(r).length ? 'Registrar que volvió (entrada)' : 'Registrar entrada'}>
                    <LogIn size={14} />
                  </ActionCircleBtn>
                  <ActionCircleBtn variant="danger" disabled={!abierto}
                    onClick={() => setSalida({ r, hora: esHoy && !abierto?.sin_salida ? horaActual() : '', tipo: 'Fin de jornada', motivo: '' })}
                    title={abierto ? 'Registrar salida (fin de jornada o permiso)' : 'No tiene una entrada abierta'}>
                    <LogOut size={14} />
                  </ActionCircleBtn>
                  <ActionCircleBtn variant="gold" onClick={() => abrirNovedad(r)}
                    title="Registrar novedad (permiso, incapacidad, vacaciones) u observación">
                    <CalendarX size={14} />
                  </ActionCircleBtn>
                </div>
              </td>
            </tr>
          );
        })}
      </TableShell>

      {/* La paginación solo aparece cuando hay más de 8 registros */}
      {totalPaginas > 1 && (
        <Paginacion pagina={pagina} total={totalPaginas} registros={filtrados.length} porPagina={POR_PAGINA} onCambiar={setPagina} dark={dark} />
      )}

      {/* ============ ENTRADA ============ */}
      {entrada && (
        <Modal title={`Entrada — ${entrada.r.empleado}`} icon={<LogIn size={16} color={SUCCESS} />} onClose={() => setEntrada(null)}
          onSave={guardarEntrada} saveLabel="Registrar entrada" saving={procesando} dark={dark} maxWidth="420px">
          <div style={{ fontSize: 13, color: t.subtle }}>
            {vigentes(entrada.r).length ? 'Registra la hora en que volvió al taller.' : 'Registra la hora en que llegó.'} Día: <b style={{ color: t.fg }}>{formatoFecha(dia)}</b>
          </div>
          <Field label="Hora de entrada *" dark={dark} error={errEntrada}>
            <input type="time" value={entrada.hora} autoFocus max={esHoy ? horaActual() : undefined} onChange={(e) => setEntrada({ ...entrada, hora: e.target.value })} style={estiloInput(dark, { border: `1px solid ${errEntrada ? DANGER : t.border}` })} />
          </Field>
        </Modal>
      )}

      {/* ============ SALIDA ============ */}
      {salida && (
        <Modal title={`Salida — ${salida.r.empleado}`} icon={<LogOut size={16} color={DANGER} />} onClose={() => setSalida(null)}
          onSave={guardarSalida} saveLabel="Registrar salida" saving={procesando} dark={dark} maxWidth="460px">
          <Field label="Hora de salida *" dark={dark} error={errSalida}>
            <input type="time" value={salida.hora} autoFocus max={esHoy ? horaActual() : undefined} onChange={(e) => setSalida({ ...salida, hora: e.target.value })} style={estiloInput(dark, { border: `1px solid ${errSalida ? DANGER : t.border}` })} />
          </Field>
          <Field label="Tipo de salida *" dark={dark}>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['Fin de jornada', 'Permiso'] as TipoSalida[]).map((tipo) => (
                <button key={tipo} type="button" onClick={() => setSalida({ ...salida, tipo })} style={{
                  flex: 1, padding: '8px 10px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: FONT,
                  border: `1px solid ${salida.tipo === tipo ? (tipo === 'Permiso' ? WARNING : GOLD) : t.border}`,
                  background: salida.tipo === tipo ? (tipo === 'Permiso' ? WARNING_BG : `${GOLD}1F`) : 'transparent',
                  color: salida.tipo === tipo ? (tipo === 'Permiso' ? WARNING : GOLD) : t.subtle,
                }}>{tipo === 'Permiso' ? 'Permiso (vuelve después)' : 'Fin de jornada'}</button>
              ))}
            </div>
          </Field>
          {salida.tipo === 'Permiso' && (
            <Field label="Motivo del permiso *" dark={dark} error={errMotivoSalida}>
              <input value={salida.motivo} maxLength={150} placeholder="Ej. cita médica" onChange={(e) => setSalida({ ...salida, motivo: e.target.value })} style={estiloInput(dark, { border: `1px solid ${errMotivoSalida ? DANGER : t.border}` })} />
            </Field>
          )}
          <div style={{ fontSize: 12, color: t.subtle }}>
            Mientras esté fuera no se le pueden asignar tareas. Cuando vuelva, registra otra entrada con el botón verde.
          </div>
        </Modal>
      )}

      {/* ============ REGISTRAR NOVEDAD ============ */}
      {novedad && (
        <Modal title={`Novedad — ${novedad.r.empleado}`} icon={<CalendarX size={16} color={GOLD} />} onClose={() => setNovedad(null)}
          onSave={guardarNovedad} saving={procesando} dark={dark} maxWidth="480px">
          {vigentes(novedad.r).length > 0 ? (
            <div style={{ fontSize: 12, color: WARNING, fontWeight: 600 }}>
              Ese día ya tiene horas registradas, por eso está Presente. Para registrar una novedad, anula primero sus horarios.
            </div>
          ) : (
            <Field label="Estado *" dark={dark}>
              <select value={novedad.estado} onChange={(e) => setNovedad({ ...novedad, estado: e.target.value as EstadoAsistencia })} style={estiloInput(dark)}>
                {(['No presente', ...NOVEDADES] as EstadoAsistencia[]).map((e) => (
                  <option key={e} value={e}>{e === 'Permiso' ? 'Permiso completo' : e}</option>
                ))}
              </select>
            </Field>
          )}
          {esNovedad(novedad.estado) && vigentes(novedad.r).length === 0 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'start' }}>
                <Field label="Desde" dark={dark}>
                  <input type="date" value={dia} disabled style={estiloInput(dark, { opacity: 0.7 })} />
                </Field>
                <Field label="Hasta *" dark={dark} error={errHasta}>
                  <input type="date" value={novedad.hasta} min={dia} max={sumarDias(dia, MAX_DIAS_NOVEDAD - 1)}
                    onChange={(e) => setNovedad({ ...novedad, hasta: e.target.value })}
                    style={estiloInput(dark, { border: `1px solid ${errHasta ? DANGER : t.border}` })} />
                </Field>
              </div>
              {!errHasta && (
                <div style={{ fontSize: 12, color: t.subtle }}>
                  {diasEntre(dia, novedad.hasta) === 1
                    ? 'Solo este día.'
                    : <>Son <b style={{ color: t.fg }}>{diasEntre(dia, novedad.hasta)} días</b>: cada día quedará como {novedad.estado} sin tener que registrarlo otra vez.</>}
                </div>
              )}
              <Field label="Soporte (opcional)" dark={dark} error={novedad.errorArchivo}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <label style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700,
                    border: `1px dashed ${novedad.errorArchivo ? DANGER : `${GOLD}80`}`, color: novedad.errorArchivo ? DANGER : GOLD, fontFamily: FONT,
                  }}>
                    <Upload size={14} /> {novedad.archivo ? 'Cambiar archivo' : 'Subir foto o PDF'}
                    <input type="file" accept={ACEPTA_ARCHIVOS} style={{ display: 'none' }}
                      onChange={(e) => { elegirSoporte(e.target.files?.[0] ?? null); e.target.value = ''; }} />
                  </label>
                  {novedad.archivo && (
                    <span style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {novedad.archivo.name}
                      <button type="button" onClick={() => elegirSoporte(null)} title="Quitar archivo"
                        style={{ background: 'none', border: 'none', color: DANGER, cursor: 'pointer', display: 'inline-flex' }}><X size={13} /></button>
                    </span>
                  )}
                  {!novedad.archivo && novedad.r.soporte_url && (
                    <a href={urlArchivo(novedad.r.soporte_url) ?? '#'} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: INFO, fontWeight: 700 }}>Ver soporte actual</a>
                  )}
                </div>
                {!novedad.errorArchivo && <div style={{ fontSize: 11, color: t.subtle, marginTop: 4 }}>Ej. incapacidad médica. Imagen o PDF, máx. {MAX_MB} MB.</div>}
              </Field>
            </>
          )}
          {novedad.r.id_novedad && novedad.estado === 'No presente' && (
            <div style={{ fontSize: 12, color: t.subtle }}>
              La novedad deja de aplicar desde el {formatoFecha(dia)}; los días anteriores quedan como estaban.
            </div>
          )}
          <Field label="Observación (opcional)" dark={dark}>
            <input value={novedad.observacion} maxLength={150} placeholder="Ej. incapacidad por gripa, llegó tarde"
              onChange={(e) => setNovedad({ ...novedad, observacion: e.target.value })} style={estiloInput(dark)} />
          </Field>
        </Modal>
      )}

      {/* ============ ANULAR UN HORARIO ============ */}
      {anular && (
        <Modal title={`Anular horario — ${anular.m.empleado}`} icon={<Ban size={16} color={DANGER} />} onClose={() => setAnular(null)}
          onSave={guardarAnulacion} saveLabel="Anular horario" saving={procesando} dark={dark} maxWidth="460px">
          <div style={{ fontSize: 13, color: t.subtle }}>
            Horario: <b style={{ color: t.fg }}>{hhmm(anular.m.hora_entrada)} → {anular.m.hora_salida ? hhmm(anular.m.hora_salida) : 'sin salida'}</b> del {formatoFecha(anular.m.fecha)}.
            Los horarios no se editan ni se borran: queda anulado con el motivo y deja de contar. Si hace falta, registra después la hora correcta.
          </div>
          <Field label="Motivo de la anulación *" dark={dark} error={errMotivoAnular}>
            <textarea value={anular.motivo} maxLength={150} rows={3} autoFocus placeholder="Ej. se registró la entrada a la persona equivocada"
              onChange={(e) => setAnular({ ...anular, motivo: e.target.value })}
              style={estiloInput(dark, { resize: 'vertical', border: `1px solid ${errMotivoAnular ? DANGER : t.border}` })} />
          </Field>
        </Modal>
      )}
    </div>
  );
};

export default AsistenciaView;
