import React from 'react';
import { DANGER, DANGER_BG, DANGER_TXT, FONT, SUCCESS, SUCCESS_BG, SUCCESS_TXT } from '../../features/produccion/components/ui';

type Estado = 'Activo' | 'Inactivo';

/**
 * Etiqueta de estado que se puede cambiar desde la tabla (mismo estilo que en Tipos de insumo
 * y Proveedores). No cambia nada por sí sola: avisa con onCambiar para que la vista pida
 * confirmación. Con bloqueado=true se muestra fija (ej. el rol Administrador).
 */
export const EstadoSelect: React.FC<{
  estado: Estado;
  onCambiar: (nuevo: Estado) => void;
  bloqueado?: boolean;
  tituloBloqueado?: string;
}> = ({ estado, onCambiar, bloqueado = false, tituloBloqueado }) => {
  const activo = estado === 'Activo';
  const estilo: React.CSSProperties = {
    padding: '4px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, outline: 'none', fontFamily: FONT,
    background: activo ? SUCCESS_BG : DANGER_BG, color: activo ? SUCCESS_TXT : DANGER_TXT,
    border: `1px solid ${activo ? `${SUCCESS}55` : `${DANGER}55`}`,
  };
  if (bloqueado) {
    return <span title={tituloBloqueado} style={{ ...estilo, display: 'inline-block', padding: '4px 10px', cursor: 'not-allowed' }}>{estado}</span>;
  }
  return (
    <select
      value={estado}
      onChange={(e) => { const nuevo = e.target.value as Estado; if (nuevo !== estado) onCambiar(nuevo); }}
      title="Cambiar estado"
      aria-label="Cambiar estado"
      style={{ ...estilo, cursor: 'pointer' }}
    >
      <option value="Activo">Activo</option>
      <option value="Inactivo">Inactivo</option>
    </select>
  );
};
