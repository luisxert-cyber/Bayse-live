// Spanish translation of the Privacy Policy (app/privacy/page.tsx). Keep it in step with the English, section for section.
import { COMPANY, SUPPORT_EMAIL } from '@/lib/site/offer';
import { PrivacyTable, type LegalMeta, type PrivacyProps } from './shared';

export const privacyMetaEs: LegalMeta = {
  title: 'Política de privacidad',
  heading: 'Política de privacidad de The BAYSE Club',
  updated: 'Última actualización: 19 de noviembre de 2026',
  note: 'Esta es una traducción para tu comodidad. Si hay alguna diferencia con la versión en inglés, se aplica la versión en inglés.',
};

const ROWS: [string, string, string][] = [
  ['Tu nombre, correo electrónico, datos de acceso, perfil y respuestas de bienvenida, como tu experiencia en Pilates y tus preferencias de entrenamiento', 'Crear y gestionar tu cuenta, prestarte tu membresía y personalizar tu experiencia', 'Contrato'],
  ['Tu membresía, reservas, asistencia y actividad en la app, como los entrenamientos completados', 'Ofrecer entrenamientos a la carta, clases en directo y coaching, registrar tu progreso y enviarte avisos sobre tu cuenta o tus reservas', 'Contrato'],
  ['Tus datos de facturación, estado de los pagos, transacciones, reembolsos y facturas', 'Procesar los pagos a través de Stripe y gestionar tu suscripción. Conservar registros con fines fiscales y contables', 'Contrato y obligación legal'],
  ['El estado de tu membresía de estudio y los identificadores de tu cuenta, facilitados por el operador del estudio BAYSE o comprobados con la información que nos das', 'Verificar y mantener el acceso incluido con una membresía de estudio BAYSE que cumpla los requisitos', 'Interés legítimo en prestar y verificar la ventaja para miembros de estudio'],
  ['Tu nombre visible, tu foto de perfil si la añades, tus publicaciones, comentarios, actividad en grupos y denuncias', 'Gestionar la comunidad de miembros y moderar el contenido, investigar las denuncias y proteger a las miembros', 'Contrato para las funciones de comunidad. Interés legítimo en mantener la comunidad segura'],
  ['Tus mensajes a ayuda o a tu instructora, y los datos de la sesión, como tu nombre visible, la imagen de tu cámara o el sonido de tu micrófono si están activados, y el chat si lo usas', 'Responder a consultas y solicitudes de ayuda, y prestar las clases en directo o las sesiones privadas', 'Contrato para la ayuda a miembros y las sesiones. Interés legítimo en responder a consultas generales'],
  ['Información técnica, como tu dirección IP, tipo de dispositivo y navegador, actividad de inicio de sesión y registros de errores', 'Mantener la app segura, evitar usos indebidos y diagnosticar fallos', 'Interés legítimo en operar y proteger el servicio'],
  ['Tu correo electrónico y tus preferencias de marketing', 'Enviarte las ofertas que aceptas recibir y registrar tus elecciones', 'Consentimiento para el marketing opcional. Interés legítimo en conservar un registro de tu baja'],
  ['Información analítica opcional, como las pantallas visitadas o las interacciones con la app', 'Entender cómo usan el servicio las miembros e identificar mejoras', 'Consentimiento cuando pedimos usar analítica opcional'],
];

export function PrivacyEs({ mail }: PrivacyProps) {
  return (
    <>
      <h2>¿Quién es responsable de tu información?</h2>
      <p>Northwest Reformer Pilates Ltd, que opera como The BAYSE Club, es el responsable del tratamiento de la información personal a la que se refiere esta política. Esta política se aplica a la app y al sitio web de BAYSE Club, incluidos tu cuenta, los entrenamientos a la carta, las clases en directo, el coaching privado y la comunidad de miembros. Para cualquier pregunta o para ejercer tus derechos de privacidad, escribe a {mail} o por correo postal a {COMPANY.name}, {COMPANY.office}. Número de sociedad {COMPANY.number}. Tratamos tu información personal conforme a la legislación de protección de datos aplicable del Reino Unido, incluidos el UK GDPR y la Data Protection Act 2018. La política de privacidad de los estudios BAYSE explica cómo trata BAYSE la información sobre los servicios en el estudio.</p>

      <h2>Qué recogemos y por qué</h2>
      <PrivacyTable head={['Información', 'Cómo la usamos', 'Nuestra base legal']} rows={ROWS} />
      <p>Obtenemos información de ti, de tu uso de la app y, cuando corresponde, de Stripe y del operador del estudio BAYSE que te presta tu membresía. Necesitamos ciertos datos de cuenta y de pago para activar una membresía de pago. Sin esos datos, puede que no podamos crear tu cuenta ni procesar tu suscripción.</p>

      <h2>Información de salud y sesiones privadas</h2>
      <p>Antes de tu primera clase te pedimos que completes un breve cuestionario de salud (preguntas de sí o no sobre tu salud) y que aceptes nuestros términos de salud y seguridad. Usamos tus respuestas para ayudarte a hacer ejercicio de forma segura, y te pedimos tu consentimiento explícito antes de guardarlas. Tus respuestas solo pueden verlas tú y los administradores de BAYSE. Si reservas una sesión privada, a tu instructora solo se le indica si nos has comunicado un problema de salud, para que pueda preguntarte por él; no ve tus respuestas. Las demás miembros y los anunciantes nunca ven esta información. Te pedimos que confirmes el cuestionario de salud cada 12 meses y conservamos cada registro con su fecha mientras tu cuenta esté abierta, y después solo cuando sea necesario para una reclamación legal.</p>
      <p>Si decides compartir información sobre una lesión, un embarazo, una afección médica u otra cuestión de salud mediante un formulario privado de valoración o de coaching, la usamos para hablar de ejercicios o adaptaciones adecuados. Te pedimos tu consentimiento explícito antes de usar esta información con ese fin. Puedes retirarlo en cualquier momento escribiendo a {SUPPORT_EMAIL}. La retirada se aplica al uso futuro y puede afectar a la orientación que podemos ofrecerte. Compartimos los datos pertinentes con la instructora que te acompaña cuando es necesario para ese fin.</p>
      <p>Cuando te unes a una clase grupal en directo, las demás participantes pueden ver tu nombre visible y tu vídeo, oírte si tu micrófono está activado y leer los mensajes que compartes con el grupo. El coaching privado se realiza en Zoom. Si una sesión se va a grabar, explicamos la finalidad, la base legal, quién podrá verla y el plazo de conservación antes de que empiece la grabación.</p>

      <h2>Pagos, proveedores de servicios y visibilidad en la comunidad</h2>
      <p>Stripe gestiona los pagos con tarjeta. The BAYSE Club recibe información de pagos y suscripciones, como el estado de las transacciones, los importes y las fechas de renovación. Stripe trata los datos completos de la tarjeta a través de su servicio de pagos. Lee la <a href="https://stripe.com/gb/privacy" className="underline">política de privacidad de Stripe</a>.</p>
      <p>Compartimos información, cuando es necesario, con las instructoras y con los proveedores que nos ayudan a gestionar la app, entre ellos Netlify para el alojamiento, Supabase para las cuentas y el almacenamiento de datos, Zoom para las sesiones de vídeo, y proveedores de correo electrónico transaccional o de distribución de vídeo. También podemos compartir información pertinente con nuestros contables, asesores profesionales o autoridades cuando sea necesario para su trabajo o lo exija la ley.</p>
      <p>Tu nombre visible, tu foto de perfil si la añades y tus aportaciones en la comunidad pueden ser visibles para otras miembros con acceso al espacio donde las compartes. Usa nuestros canales privados de contacto o de coaching para la información de salud.</p>

      <h2>Transferencias internacionales</h2>
      <p>Algunos proveedores pueden almacenar información personal fuera del Reino Unido o acceder a ella desde fuera. Cuando la legislación de protección de datos del Reino Unido exige garantías, nos basamos en una decisión de adecuación del Reino Unido o en garantías contractuales, como el UK International Data Transfer Agreement o el UK Addendum a las cláusulas contractuales tipo de la UE, según corresponda. Puedes contactarnos para conocer las garantías que se aplican a tu información.</p>

      <h2>Cómo protegemos tu información</h2>
      <p>Aplicamos medidas técnicas y organizativas para proteger la información personal y limitamos el acceso a las personas que lo necesitan para prestar, dar soporte o proteger el servicio.</p>

      <h2>Cuánto tiempo conservamos la información</h2>
      <p>Conservamos los registros de cuenta, reservas y entrenamientos mientras sean necesarios para prestarte tu membresía. Tras el cierre, conservamos solo la información necesaria para un fin concreto, como la contabilidad, la respuesta a solicitudes pendientes, la seguridad o las reclamaciones legales. Decidimos durante cuánto tiempo conservarla teniendo en cuenta el motivo por el que se recogió, los requisitos legales aplicables y cualquier disputa en curso.</p>
      <p>Revisamos la información de salud en relación con la finalidad de coaching o de seguridad para la que se recogió y la conservamos solo mientras sea necesaria para esa finalidad, salvo que exista otro motivo legal. Cuando te das de baja del marketing, podemos conservar un registro de tu baja para poder respetarla. Cuando la información ya no es necesaria, la eliminamos o la anonimizamos cuando procede.</p>

      <h2>Cookies y mensajes</h2>
      <p>Usamos cookies esenciales y un almacenamiento similar del navegador para funciones como iniciar sesión y mantener tu sesión segura. Esto incluye un identificador aleatorio de dispositivo que nos permite limitar cuántos dispositivos pueden usar una misma membresía; no se usa para publicidad ni seguimiento. Cuando se requiere consentimiento para tecnologías opcionales de analítica o publicidad, lo pedimos antes de usarlas. Si la app usa un seguimiento opcional que requiere consentimiento, puedes revisar tus elecciones y retirar el consentimiento desde los controles de cookies.</p>
      <p>Puedes darte de baja del marketing con el enlace de nuestros correos o contactándonos. Seguirás recibiendo mensajes de servicio sobre tu cuenta, tus pagos y tus reservas.</p>

      <h2>Tus derechos de privacidad</h2>
      <p>Puedes pedir acceder a tu información personal, corregirla, suprimirla, limitar su uso o recibir una copia portable cuando estos derechos sean aplicables. Puedes retirar tu consentimiento en cualquier momento cuando nos basemos en él.</p>
      <p>Puedes oponerte al marketing directo en cualquier momento. También puedes oponerte al tratamiento basado en el interés legítimo.</p>

      <h2>Actualizar o eliminar tu información</h2>
      <p>Puedes actualizar en la app los datos de tu cuenta que tienes disponibles. Para recibir ayuda o solicitar la eliminación de tu cuenta, escribe a {SUPPORT_EMAIL}. Puede que necesitemos verificar tu identidad antes de atender una solicitud. Te explicaremos si necesitamos conservar información por un motivo legal, como obligaciones contables o una reclamación legal en curso. Retirar el consentimiento no afecta al tratamiento que era lícito antes de retirarlo.</p>

      <h2>Reclamaciones</h2>
      <p>Si te preocupa cómo tratamos tu información, escribe a {SUPPORT_EMAIL}. También puedes presentar una reclamación ante la <a href="https://ico.org.uk/make-a-complaint/" className="underline">Information Commissioner’s Office</a>, la autoridad de protección de datos del Reino Unido.</p>
    </>
  );
}
