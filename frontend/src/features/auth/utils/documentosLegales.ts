/**
 * Términos y condiciones + política de tratamiento de datos personales (HU_02.2.3 / CU_02.2.3).
 *
 * Para publicar una versión nueva: cambie el texto, suba VERSION_DOCUMENTOS y registre la misma
 * versión como vigente en la tabla tb_terminos (ver backend/database/22_terminos_y_condiciones.sql).
 * El backend solo acepta la versión que está vigente, así la prueba guarda lo que el usuario leyó.
 */
export const VERSION_DOCUMENTOS = '1.0';
export const FECHA_DOCUMENTOS = 'noviembre de 2026';
export const RESPONSABLE = 'Taller y Confecciones CDS';

export interface SeccionDocumento {
  titulo: string;
  parrafos: string[];
}

export interface DocumentoLegal {
  id: 'terminos' | 'datos';
  titulo: string;
  secciones: SeccionDocumento[];
}

export const TERMINOS_Y_CONDICIONES: DocumentoLegal = {
  id: 'terminos',
  titulo: 'Términos y condiciones de uso',
  secciones: [
    {
      titulo: '1. Objeto',
      parrafos: [
        `Estos términos regulan el uso del Sistema de Gestión Eslabón, el aplicativo de ${RESPONSABLE} para gestionar remisiones, producción, inventario, asistencia y entregas. Al marcar «He leído y acepto» usted declara que los leyó y que está de acuerdo con ellos.`,
      ],
    },
    {
      titulo: '2. Cuentas de usuario',
      parrafos: [
        'Los empleados reciben su cuenta del taller y los clientes la crean al registrarse o con la invitación que les llega al correo.',
        'La cuenta es personal e intransferible. Usted es responsable de guardar su contraseña en secreto y de avisar al taller si cree que otra persona la conoce.',
      ],
    },
    {
      titulo: '3. Uso permitido',
      parrafos: [
        'El aplicativo solo se usa para asuntos de la relación laboral o comercial con el taller.',
        'No está permitido entrar a información que no le corresponde, suplantar a otra persona, cargar archivos dañinos ni intentar alterar el funcionamiento del sistema.',
      ],
    },
    {
      titulo: '4. Información que se registra',
      parrafos: [
        'Usted se compromete a registrar información verdadera y actualizada.',
        'El cliente responde por las fichas técnicas, tallas e insumos que envía. El empleado registra el avance y la asistencia reales. Los registros quedan guardados con fecha y hora y pueden ser revisados por el taller.',
      ],
    },
    {
      titulo: '5. Disponibilidad',
      parrafos: [
        'El taller procura que el aplicativo funcione de forma continua, pero puede haber interrupciones por mantenimiento o por fallas ajenas, como la conexión a internet o el dispositivo del usuario.',
      ],
    },
    {
      titulo: '6. Propiedad intelectual',
      parrafos: [
        'El software, los logos y los contenidos del aplicativo pertenecen a sus titulares.',
        'Las fichas técnicas y archivos que carga el cliente siguen siendo suyos. El taller solo los usa para fabricar el pedido.',
      ],
    },
    {
      titulo: '7. Suspensión de la cuenta',
      parrafos: [
        'El taller puede inactivar la cuenta de quien incumpla estos términos o cuando termine la relación laboral o comercial.',
      ],
    },
    {
      titulo: '8. Cambios a estos términos',
      parrafos: [
        'El taller puede actualizar estos términos. Cuando se publique una versión nueva, el sistema le pedirá aceptarla en el siguiente inicio de sesión, antes de dejarlo entrar.',
      ],
    },
    {
      titulo: '9. Ley aplicable',
      parrafos: ['Estos términos se rigen por las leyes de la República de Colombia.'],
    },
  ],
};

export const POLITICA_DATOS: DocumentoLegal = {
  id: 'datos',
  titulo: 'Política de tratamiento de datos personales',
  secciones: [
    {
      titulo: '1. Responsable del tratamiento',
      parrafos: [
        `${RESPONSABLE} es responsable del tratamiento de sus datos personales, de acuerdo con la Ley 1581 de 2012 y el Decreto 1377 de 2013 (hoy compilado en el Decreto 1074 de 2015).`,
      ],
    },
    {
      titulo: '2. Datos que se recogen',
      parrafos: [
        'Datos de identificación y contacto: tipo y número de documento, nombre o razón social, persona de contacto, correo, teléfono y dirección.',
        'Para los empleados, además: la asistencia (entrada, salida y novedades) y la producción que reportan.',
        'Datos de la cuenta: contraseña cifrada, fechas de acceso y la prueba de aceptación de estos documentos.',
        'El aplicativo no pide datos sensibles. Si se registra una incapacidad, solo se anota la novedad, nunca el diagnóstico.',
      ],
    },
    {
      titulo: '3. Para qué se usan',
      parrafos: [
        'Crear y administrar su cuenta y su acceso al aplicativo.',
        'Gestionar remisiones, producción, entregas, asignación de tareas, asistencia y avance diario.',
        'Enviarle correos sobre la operación: códigos de verificación, invitaciones, contraseñas temporales y avisos de su pedido.',
        'Cumplir obligaciones legales y llevar estadísticas internas del taller.',
      ],
    },
    {
      titulo: '4. Sus derechos',
      parrafos: [
        'Como titular de los datos usted puede (artículo 8 de la Ley 1581 de 2012): conocer, actualizar y corregir sus datos; pedir prueba de la autorización que dio; saber cómo se usan; presentar quejas ante la Superintendencia de Industria y Comercio; revocar la autorización o pedir que se borren sus datos cuando no exista un deber legal o contractual de conservarlos; y consultarlos gratis.',
      ],
    },
    {
      titulo: '5. Cómo ejercerlos',
      parrafos: [
        'Escriba al taller por sus canales de contacto indicando su nombre, documento y lo que solicita.',
        'Las consultas se responden en máximo 10 días hábiles (prorrogables 5 días más) y los reclamos en máximo 15 días hábiles (prorrogables 8 días más), como lo indica la ley.',
      ],
    },
    {
      titulo: '6. Seguridad',
      parrafos: [
        'Las contraseñas se guardan cifradas, cada usuario solo ve lo que le permite su rol y las sesiones se cierran cuando se cambia la contraseña.',
      ],
    },
    {
      titulo: '7. Conservación y entrega a terceros',
      parrafos: [
        'Los datos se conservan mientras dure la relación con el taller y el tiempo que exija la ley.',
        'No se venden ni se ceden. Los proveedores de tecnología (alojamiento de la base de datos y envío de correos) los tratan solo por encargo del taller y con deber de confidencialidad.',
      ],
    },
    {
      titulo: '8. Vigencia',
      parrafos: [
        'Esta política rige desde su publicación. Si cambia, el sistema le pedirá aceptar la versión nueva en el siguiente inicio de sesión.',
      ],
    },
  ],
};
