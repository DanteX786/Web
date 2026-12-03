// Validaciones del inicio de sesión y registro (PBI-13). Son las MISMAS reglas del
// backend (app/application/validaciones.py); el backend vuelve a validar todo.
import type { TipoDocumento, TipoTelefono } from "../services/authService";

const CORREO = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+-]{1,64}(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;
const ESPECIALES = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`¿¡°¬]/;

/** Errores de escritura comunes en los dominios más usados. */
const DOMINIOS_MAL_ESCRITOS: Record<string, string> = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gnail.com": "gmail.com",
  "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmail.om": "gmail.com",
  "gmail.es": "gmail.com", "gmal.com": "gmail.com", "gmaill.com": "gmail.com",
  "hotmial.com": "hotmail.com", "hotmal.com": "hotmail.com", "hotmai.com": "hotmail.com",
  "hotmail.co": "hotmail.com", "hotmail.con": "hotmail.com", "homail.com": "hotmail.com", "hormail.com": "hotmail.com",
  "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.con": "yahoo.com", "yhoo.com": "yahoo.com",
  "outlok.com": "outlook.com", "outlook.co": "outlook.com", "outlook.con": "outlook.com", "otlook.com": "outlook.com",
  "icloud.co": "icloud.com", "iclod.com": "icloud.com",
};

export const soloDigitos = (v: string) => v.replace(/\D/g, "");

export function validarCorreo(correo: string): string | null {
  const v = correo.trim().toLowerCase();
  if (!v) return "Ingresa el correo electrónico.";
  if (v.length > 100) return "El correo es demasiado largo.";
  if (!CORREO.test(v)) return "Correo no válido. Debe ser como usuario@dominio.com (ej. nombre@gmail.com).";
  const dominio = v.split("@")[1];
  if (DOMINIOS_MAL_ESCRITOS[dominio]) return `¿Quisiste decir @${DOMINIOS_MAL_ESCRITOS[dominio]}?`;
  return null;
}

// ---------- Contraseña ----------
export const REGLAS_CONTRASENA: { texto: string; cumple: (c: string) => boolean }[] = [
  { texto: "Mínimo 8 caracteres", cumple: (c) => c.length >= 8 },
  { texto: "Una mayúscula", cumple: (c) => /[A-ZÁÉÍÓÚÑ]/.test(c) },
  { texto: "Una minúscula", cumple: (c) => /[a-záéíóúñ]/.test(c) },
  { texto: "Un número", cumple: (c) => /\d/.test(c) },
  { texto: "Un carácter especial (* . # @ !)", cumple: (c) => ESPECIALES.test(c) },
  { texto: "Sin espacios", cumple: (c) => c.length > 0 && !/\s/.test(c) },
];

export function validarContrasenaNueva(c: string): string | null {
  if (!c) return "Ingresa una contraseña.";
  if (c.length > 64) return "Máximo 64 caracteres.";
  // Dice de una vez TODO lo que le falta (ej. "La contraseña debe tener: una mayúscula, un número y un carácter especial")
  const faltan = REGLAS_CONTRASENA.filter((r) => !r.cumple(c)).map((r) => r.texto.toLowerCase());
  if (faltan.length === 0) return null;
  const lista = faltan.length === 1 ? faltan[0] : `${faltan.slice(0, -1).join(", ")} y ${faltan[faltan.length - 1]}`;
  return `La contraseña debe tener: ${lista}.`;
}

export const validarConfirmacion = (c: string, conf: string) =>
  !conf ? "Confirma la contraseña." : c === conf ? null : "Las contraseñas no coinciden.";

// ---------- Registro ----------
/** Formato de cada tipo de documento (mismas reglas del backend). */
const REGLAS_DOCUMENTO: Record<TipoDocumento, { patron: RegExp; vacio: string; mensaje: string }> = {
  NIT: { patron: /^\d{9,10}(-\d)?$/, vacio: "Ingresa el NIT.",
         mensaje: "El NIT tiene 9 o 10 dígitos y, opcional, el dígito de verificación (900123456-1)." },
  CC: { patron: /^\d{6,10}$/, vacio: "Ingresa el número de cédula.",
        mensaje: "La cédula de ciudadanía tiene entre 6 y 10 dígitos, sin puntos." },
  CE: { patron: /^\d{6,10}$/, vacio: "Ingresa el número de la cédula de extranjería.",
        mensaje: "La cédula de extranjería tiene entre 6 y 10 dígitos, sin puntos." },
  PA: { patron: /^[A-Z0-9]{5,15}$/, vacio: "Ingresa el número de pasaporte.",
        mensaje: "El pasaporte tiene entre 5 y 15 letras o números, sin espacios ni guiones." },
  PPT: { patron: /^\d{6,15}$/, vacio: "Ingresa el número del PPT.",
         mensaje: "El PPT tiene entre 6 y 15 dígitos, sin puntos." },
};

/** Limpia lo que se escribe en el número de documento según el tipo. */
export function limpiarDocumento(tipo: TipoDocumento, valor: string): string {
  if (tipo === "PA") return valor.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15);
  if (tipo === "NIT") return valor.replace(/[^\d-]/g, "").slice(0, 12);
  return soloDigitos(valor).slice(0, 15);
}

export function validarDocumento(tipo: TipoDocumento, numero: string): string | null {
  const regla = REGLAS_DOCUMENTO[tipo];
  if (!regla) return "Elige el tipo de documento.";
  const v = numero.replace(/[\s.]/g, "");
  const valor = tipo === "PA" ? v.toUpperCase() : v;
  if (!valor) return regla.vacio;
  return regla.patron.test(valor) ? null : regla.mensaje;
}

/** Persona a contactar: obligatoria cuando el cliente es una empresa (NIT). */
export function validarContacto(tipo: TipoDocumento, contacto: string): string | null {
  const v = contacto.trim();
  if (tipo !== "NIT") return null;
  if (!v) return "Escribe el nombre de la persona a contactar.";
  if (v.length < 3) return "Mínimo 3 letras.";
  if (v.length > 100) return "Máximo 100 caracteres.";
  if (!/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü .'-]+$/.test(v)) return "Solo letras y espacios.";
  return null;
}

export function validarTelefono(tipo: TipoTelefono, tel: string): string | null {
  if (!tel) return "Ingresa el número de teléfono.";
  if (tipo === "Personal") return /^3\d{9}$/.test(tel) ? null : "Celular de 10 dígitos que empiece por 3 (ej. 3001234567).";
  return /^(60\d{8}|3\d{9}|\d{7})$/.test(tel) ? null : "Fijo (60X + 7 dígitos, ej. 6044440000), celular de 10 dígitos o fijo de 7.";
}

export function validarNombre(nombre: string, tipo: TipoDocumento): string | null {
  const v = nombre.trim();
  if (!v) return tipo === "NIT" ? "Ingresa la razón social." : "Ingresa tu nombre completo.";
  if (v.length < 3) return "Mínimo 3 caracteres.";
  if (v.length > 100) return "Máximo 100 caracteres.";
  if (!/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9 .,&'-]+$/.test(v)) return "Solo letras, números, espacios y . , & ' -";
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(v)) return "Debe contener letras.";
  return null;
}

export function validarDireccion(dir: string): string | null {
  const v = dir.trim();
  if (!v) return null; // opcional
  if (v.length < 5) return "La dirección es muy corta.";
  if (v.length > 150) return "Máximo 150 caracteres.";
  return null;
}
