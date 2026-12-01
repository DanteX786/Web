import React, { useEffect } from 'react';
import { FileText, X } from 'lucide-react';

import { FECHA_DOCUMENTOS, VERSION_DOCUMENTOS, type DocumentoLegal } from '../utils/documentosLegales';

const GOLD = '#C9A227';
const GOLD_LIGHT = '#E6B84A';
const FONT = 'Montserrat, sans-serif';

/** Ventana para leer completo los términos y condiciones o la política de datos (CU_02.2.3). */
export const DocumentoLegalModal: React.FC<{ doc: DocumentoLegal; dark?: boolean; onClose: () => void }> = ({ doc, dark = false, onClose }) => {
  const cardBg = dark ? '#1E1E1E' : '#FFFFFF';
  const fg = dark ? '#F8F9FA' : '#121212';
  const subtle = dark ? '#9A9A9A' : '#6B6B6B';
  const borde = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';

  // Esc cierra la ventana
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [onClose]);

  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 16, zIndex: 50,
    }}>
      <div role="dialog" aria-modal="true" aria-label={doc.titulo} onClick={(e) => e.stopPropagation()} style={{
        background: cardBg, color: fg, borderRadius: 14, width: '100%', maxWidth: 680, maxHeight: '85vh',
        display: 'flex', flexDirection: 'column', border: `1px solid ${borde}`, fontFamily: FONT, textAlign: 'left',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 20px', borderBottom: `1px solid ${borde}` }}>
          <FileText size={18} color={GOLD} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 800 }}>{doc.titulo}</div>
            <div style={{ fontSize: 11, color: subtle }}>Versión {VERSION_DOCUMENTOS} · {FECHA_DOCUMENTOS}</div>
          </div>
          <button type="button" onClick={onClose} title="Cerrar" style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: 4 }}>
            <X size={18} color={subtle} />
          </button>
        </div>
        <div style={{ overflowY: 'auto', padding: '16px 20px' }}>
          {doc.secciones.map((s) => (
            <div key={s.titulo} style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 4 }}>{s.titulo}</div>
              {s.parrafos.map((p) => (
                <p key={p} style={{ fontSize: 13, lineHeight: 1.6, color: fg, margin: '0 0 6px' }}>{p}</p>
              ))}
            </div>
          ))}
        </div>
        <div style={{ padding: '12px 20px', borderTop: `1px solid ${borde}`, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} style={{
            padding: '9px 18px', borderRadius: 8, border: 'none', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`,
            color: '#121212', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: FONT,
          }}>Entendido</button>
        </div>
      </div>
    </div>
  );
};
