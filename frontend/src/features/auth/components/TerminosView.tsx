import React, { useState } from 'react';
import { AlertTriangle, CheckCircle, FileText, LogOut, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import logo_blanco from '../../../../public/images/logo blanco.png';
import logo_negro from '../../../../public/images/logo negro.png';

import { authService, type Usuario } from '../services/authService';
import {
  FECHA_DOCUMENTOS, POLITICA_DATOS, TERMINOS_Y_CONDICIONES, VERSION_DOCUMENTOS, type DocumentoLegal,
} from '../utils/documentosLegales';
import { mensajeError } from '../../../shared/utils/api';
import { DocumentoLegalModal } from './DocumentoLegalModal';

const GOLD = '#C9A227';
const GOLD_LIGHT = '#E6B84A';
const DANGER = '#DC3545';
const FONT = 'Montserrat, sans-serif';

interface Props {
  usuario: Usuario;
  dark?: boolean;
  /** Ya aceptó: entra al sistema con el usuario actualizado. */
  onAceptado: (usuario: Usuario) => void;
  /** No acepta: sale (no puede usar el sistema sin aceptar). */
  onSalir: () => void;
}

/**
 * CU_02.2.3 Aceptar términos y tratamiento de datos.
 * Se muestra al iniciar sesión si el usuario nunca los aceptó o si se publicó una versión nueva.
 * Sin marcar la casilla no se puede continuar (CA_02.2.3-01, 02 y 04).
 */
export const TerminosView: React.FC<Props> = ({ usuario, dark = false, onAceptado, onSalir }) => {
  const [acepta, setAcepta] = useState(false);
  const [leyendo, setLeyendo] = useState<DocumentoLegal | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const bg = dark ? '#121212' : '#F8F9FA';
  const cardBg = dark ? '#1E1E1E' : '#FFFFFF';
  const fg = dark ? '#F8F9FA' : '#121212';
  const subtle = dark ? '#9A9A9A' : '#6B6B6B';
  const borde = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';

  const aceptar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acepta) { setError('Debes marcar «He leído y acepto» para continuar.'); return; }
    setGuardando(true);
    setError('');
    try {
      const actualizado = await authService.aceptarTerminos(VERSION_DOCUMENTOS);
      toast.success('¡Gracias! Quedó guardada tu aceptación.');
      onAceptado(actualizado);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  };

  const enlace = (doc: DocumentoLegal, texto: string) => (
    <button type="button" onClick={() => setLeyendo(doc)} style={{
      background: 'none', border: 'none', padding: 0, color: GOLD, fontWeight: 700, cursor: 'pointer',
      textDecoration: 'underline', fontSize: 'inherit', fontFamily: FONT,
    }}>{texto}</button>
  );

  return (
    <div style={{ minHeight: '100vh', background: bg, display: 'flex', padding: '32px 16px', fontFamily: FONT, color: fg }}>
      <div style={{ width: '100%', maxWidth: 520, margin: 'auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <img src={dark ? logo_negro : logo_blanco} alt="Logo" style={{ height: 64, width: 'auto', objectFit: 'contain' }} />
          <div style={{ fontSize: 11, fontWeight: 700, color: subtle, textTransform: 'uppercase', letterSpacing: '0.12em', marginTop: 10 }}>
            Sistema de Gestión — Eslabón
          </div>
        </div>

        <div style={{ background: cardBg, border: `1px solid ${borde}`, borderRadius: 14, padding: 24, boxShadow: '0 8px 24px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <ShieldCheck size={20} color={GOLD} />
            <h1 style={{ fontSize: 21, fontWeight: 800, margin: 0 }}>Términos y tratamiento de datos</h1>
          </div>
          <p style={{ fontSize: 13, color: subtle, margin: '0 0 18px', lineHeight: 1.5 }}>
            Hola {usuario.nombre}. Antes de entrar al sistema, lee y acepta los términos y condiciones de uso
            y la política de tratamiento de datos personales (Ley 1581 de 2012).
          </p>

          {/* Documentos para leer completos */}
          <div style={{ display: 'grid', gap: 8, marginBottom: 18 }}>
            {[TERMINOS_Y_CONDICIONES, POLITICA_DATOS].map((doc) => (
              <button key={doc.id} type="button" onClick={() => setLeyendo(doc)} style={{
                display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '11px 12px',
                background: 'transparent', border: `1px solid ${borde}`, borderRadius: 10, cursor: 'pointer', color: fg, fontFamily: FONT,
              }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = GOLD; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = borde; }}>
                <FileText size={16} color={GOLD} />
                <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{doc.titulo}</span>
                <span style={{ fontSize: 12, color: GOLD, fontWeight: 700 }}>Leer</span>
              </button>
            ))}
          </div>

          {error && (
            <div style={{ background: `${DANGER}15`, border: `1px solid ${DANGER}30`, borderRadius: 8, padding: '10px 12px', display: 'flex', gap: 8, marginBottom: 14 }}>
              <AlertTriangle size={14} color={DANGER} style={{ flexShrink: 0, marginTop: 1 }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: DANGER }}>{error}</span>
            </div>
          )}

          <form onSubmit={aceptar} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.5, cursor: 'pointer' }}>
              <input type="checkbox" checked={acepta} onChange={(e) => { setAcepta(e.target.checked); setError(''); }}
                style={{ marginTop: 3, width: 16, height: 16, accentColor: GOLD, flexShrink: 0 }} />
              <span>
                He leído y acepto los {enlace(TERMINOS_Y_CONDICIONES, 'términos y condiciones')} y
                la {enlace(POLITICA_DATOS, 'política de tratamiento de datos personales')}.
              </span>
            </label>

            <button type="submit" disabled={!acepta || guardando} style={{
              width: '100%', padding: 12, borderRadius: 10, border: 'none', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`,
              color: '#121212', fontWeight: 700, fontSize: 14, fontFamily: FONT,
              cursor: !acepta || guardando ? 'not-allowed' : 'pointer', opacity: !acepta || guardando ? 0.6 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}>
              <CheckCircle size={15} /> {guardando ? 'Guardando...' : 'Aceptar y continuar'}
            </button>
          </form>

          <button type="button" onClick={onSalir} style={{
            marginTop: 14, width: '100%', background: 'none', border: 'none', color: subtle, fontSize: 12, fontWeight: 600,
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: FONT,
          }}>
            <LogOut size={13} /> No acepto, salir
          </button>

          <div style={{ marginTop: 14, fontSize: 11, color: subtle, textAlign: 'center' }}>
            Versión {VERSION_DOCUMENTOS} · {FECHA_DOCUMENTOS}
          </div>
        </div>
      </div>

      {/* ============ Leer el documento completo ============ */}
      {leyendo && <DocumentoLegalModal doc={leyendo} dark={dark} onClose={() => setLeyendo(null)} />}
    </div>
  );
};
