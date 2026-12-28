import type { Seccion } from './sesion';

/** Un paso de la guia. Con `si`, solo lo ve quien tiene ese permiso. */
export interface Paso {
  texto: string;
  si?: Seccion;
}

export interface Guia {
  titulo: string;
  /** Para que sirve la pantalla, en una frase. */
  para: string;
  pasos: Paso[];
  ojo?: Paso[];
  /** Basta con uno de estos permisos para que la guia le corresponda. */
  secciones: Seccion[];
  ruta: RegExp;
}

/**
 * El manual de uso, una guia por pantalla. Se muestra la de la pantalla donde
 * esta la persona y, aparte, solo las de las pantallas que su rol usa. Al
 * cambiar un boton de nombre hay que cambiarlo tambien aqui.
 */
export const GUIAS: Guia[] = [
  {
    titulo: 'Inicio',
    para: 'Ver de un vistazo qué pedidos hay abiertos y cuánto falta cobrar.',
    ruta: /^\/$/,
    secciones: ['inicio'],
    pasos: [
      { texto: 'Si arriba dice que la caja está cerrada, tócalo para abrirla. Sin caja abierta no se puede cobrar.' },
      { texto: 'Toca cualquier pedido de las listas para abrirlo.' },
    ],
  },
  {
    titulo: 'Mesas',
    para: 'Abrir una mesa y tomar su pedido.',
    ruta: /^\/mesas$/,
    secciones: ['mesas'],
    pasos: [
      { texto: 'Toca una mesa que diga «Libre». Queda abierta y pasas a elegir los productos.' },
      { texto: 'Las mesas en amarillo están ocupadas: muestran cuánto llevan y hace cuánto se abrieron. Tócalas para seguir con su pedido.' },
    ],
    ojo: [
      { texto: 'Si abriste una mesa por error, entra al pedido, toca «Más opciones» y «Anular pedido».' },
    ],
  },
  {
    titulo: 'Tomar un pedido',
    para: 'Elegir los productos y mandarlos a cocina.',
    ruta: /^\/pedido\/\d+$/,
    secciones: ['mesas', 'llevar', 'domicilios'],
    pasos: [
      { texto: 'Toca los productos de la carta para agregarlos. Puedes buscarlos por nombre o por categoría.' },
      { texto: 'Con − y + cambias la cantidad. Si lo quieren distinto, toca «Quitar ingredientes o poner nota».' },
      { texto: 'Toca «Enviar e imprimir comanda» y lleva el papel a cocina. Así se enteran del pedido.' },
      { texto: 'Si después agregan algo, vuelve a enviar: la nueva comanda trae solo lo nuevo y dice «ADICIÓN».' },
      { texto: 'Cuando vayan a pagar, toca «Cobrar».', si: 'cobrar' },
    ],
    ojo: [
      { texto: 'Lo que dice «falta enviar a cocina» todavía no lo están preparando.' },
      { texto: 'Si quitas algo que ya se envió, avísale a cocina de palabra.' },
      { texto: 'En «Más opciones» puedes reimprimir la comanda, cambiar los datos o anular el pedido.' },
      { texto: 'La cuenta para la mesa también se imprime desde «Más opciones».', si: 'cobrar' },
    ],
  },
  {
    titulo: 'Cobrar',
    para: 'Registrar el dinero que entra por un pedido.',
    ruta: /^\/pedido\/\d+\/cobrar$/,
    secciones: ['cobrar'],
    pasos: [
      { texto: 'Pregunta por la propina, que es voluntaria, y elige una opción.' },
      { texto: 'Elige cómo paga. En efectivo puedes escribir con cuánto paga y la app calcula el cambio.' },
      { texto: 'Revisa el valor y toca el botón verde «Cobrar».' },
      { texto: 'Si paga por partes, cambia «¿Cuánto paga ahora?», cobra y repite con el otro medio.' },
      { texto: 'En pagos por Nequi, Bre-B o transferencia, agrega la foto del pago.' },
    ],
    ojo: [
      { texto: 'Si es un domicilio en efectivo, marca «Ya está aquí, en caja» solo si tienes la plata en la mano. Si el cliente paga en la puerta, toca «El cliente paga al recibir».' },
      { texto: 'Si registraste mal un pago, toca «anular» al lado del pago y vuelve a cobrar.' },
    ],
  },
  {
    titulo: 'Para llevar',
    para: 'Pedidos que el cliente recoge en el local.',
    ruta: /^\/llevar$/,
    secciones: ['llevar'],
    pasos: [
      { texto: 'Escribe a nombre de quién va el pedido y toca «Seguir: elegir productos».' },
      { texto: 'Elige los productos y envía la comanda a cocina.' },
      { texto: 'Cóbralo con el botón «Cobrar». El pedido pasa a «Pagados, falta entregar».', si: 'cobrar' },
      { texto: 'Cuando el cliente lo reciba, toca «Ya se entregó».' },
    ],
    ojo: [
      { texto: 'Si hay que llevárselo a la casa, se toma en Domicilios y no aquí.' },
      { texto: 'No se puede cerrar el turno con pedidos pagados sin entregar.', si: 'caja' },
    ],
  },
  {
    titulo: 'Domicilios: tomar el pedido',
    para: 'Anotar los datos del cliente y su pedido.',
    ruta: /^\/domicilios$/,
    secciones: ['domicilios'],
    pasos: [
      { texto: 'Escribe nombre, teléfono, dirección y valor del domicilio.' },
      { texto: 'Escribe la dirección completa. Si no es en Soledad, agrega el municipio: con eso el domiciliario abre la ruta en Google Maps.' },
      { texto: 'Pregunta cómo va a pagar y márcalo. De eso depende lo que le sale al domiciliario.' },
      { texto: 'Toca «Seguir: elegir productos», arma el pedido y envía la comanda a cocina.' },
      { texto: 'Con «Imprimir para la bolsa» sale el recibo que va con el pedido.', si: 'cobrar' },
    ],
    ojo: [
      { texto: 'Aquí no se elige el domiciliario. Eso se hace en Despachar.' },
    ],
  },
  {
    titulo: 'Domicilios: despachar',
    para: 'Decidir quién lleva cada pedido y marcar cuándo sale.',
    ruta: /^\/asignacion$/,
    secciones: ['asignacion'],
    pasos: [
      { texto: 'En «Sin domiciliario», toca el nombre de quien lo va a llevar. Al lado dice si está libre o cuántos pedidos tiene.' },
      { texto: 'Cuando le entregues la bolsa, toca «Despachar». El pedido pasa a «En la calle».' },
      { texto: 'Si te equivocaste de persona, toca su nombre otra vez para quitarlo.' },
    ],
    ojo: [
      { texto: 'Si un pedido dice «Debe pagar antes: aún no ha pagado», confirma con caja antes de despacharlo.' },
    ],
  },
  {
    titulo: 'Domicilios: cuentas',
    para: 'Saber cuánto cobró cada domiciliario y cuánto efectivo falta que entregue.',
    ruta: /^\/domiciliarios$/,
    secciones: ['domiciliarios'],
    pasos: [
      { texto: 'En «Cuentas con los domiciliarios» ves cuánto recibió cada uno, cuánto es suyo por los domicilios y cuánto debe entregar.' },
      { texto: 'Si dice «El negocio le debe», elige si se lo descuentas de lo que entrega o se lo pagas aparte. Hazlo antes de recibirle el efectivo.', si: 'caja' },
      { texto: 'Cuenta lo que te entrega, escribe el valor y toca «Recibir». Puede ser por partes.', si: 'caja' },
      { texto: 'Revisa «Pagos digitales sin foto»: confirma que ese dinero sí llegó a la cuenta.', si: 'cobrar' },
    ],
    ojo: [
      { texto: 'El efectivo lo recibe solo quien maneja la caja.' },
      { texto: 'Si anotaste mal una entrega, toca «anular» y vuelve a recibirla.', si: 'caja' },
    ],
  },
  {
    titulo: 'Tienda online',
    para: 'Responder los pedidos que los clientes hacen por su cuenta.',
    ruta: /^\/pedidos-tienda$/,
    secciones: ['tienda'],
    pasos: [
      { texto: 'Cuando entra un pedido suena un aviso y aparece una franja amarilla en cualquier pantalla. Tócala para verlo.' },
      { texto: 'Revisa la dirección y el valor del domicilio. Puedes cambiar el valor antes de aceptar.' },
      { texto: 'Elige en cuánto tiempo estará y toca «Aceptar e imprimir comanda». Lleva el papel a cocina.' },
      { texto: 'Toca «Avisar por WhatsApp»: se abre el chat del cliente con el mensaje ya escrito y tú lo envías.' },
      { texto: 'Desde ahí el pedido sigue igual que los demás, en Domicilios o en Para llevar.' },
    ],
    ojo: [
      { texto: 'Si paga por Nequi o Bre-B, el aviso suena cuando envía la captura. Mira en tu cuenta que el dinero haya llegado y toca «El pago llegó»: queda cobrado, con la foto guardada, y sale la comanda. Si es a domicilio, toca «Despachar» para asignarle domiciliario. Si no ha llegado, toca «No ha llegado» y le pedimos otra captura.' },
      { texto: 'El número de Nequi y la llave Bre-B se cambian en esta pantalla.', si: 'usuarios' },
      { texto: 'La tienda solo recibe pedidos si está encendida y hay un turno de caja abierto.' },
      { texto: 'Si se agota algo, quítalo en «Productos en la tienda». Sigue apareciendo en la carta del local.' },
    ],
  },
  {
    titulo: 'Caja: turno actual',
    para: 'Abrir la caja, ver lo que ha entrado y cerrar el turno.',
    ruta: /^\/caja$/,
    secciones: ['caja'],
    pasos: [
      { texto: 'Al empezar, cuenta el efectivo que dejas de base, escríbelo y toca «Abrir caja».' },
      { texto: 'Durante el turno, «Debe haber en caja ahora» ya descuenta los domicilios que son de ellos y el efectivo que no han entregado.' },
      { texto: 'Para cerrar, termina los pedidos que aparezcan en la lista y recibe el efectivo de los domiciliarios.' },
      { texto: 'Cuenta el efectivo, escribe el total y mira si cuadra. Después toca «Cerrar caja».' },
    ],
    ojo: [
      { texto: 'El turno cerrado no se vuelve a abrir. Si falta o sobra dinero, queda anotado.' },
    ],
  },
  {
    titulo: 'Caja: ventas',
    para: 'Consultar lo vendido en cada turno.',
    ruta: /^\/historial$/,
    secciones: ['historial'],
    pasos: [
      { texto: 'Elige el turno arriba y toca «Ver».' },
      { texto: 'Ves el total, cómo pagaron, los pedidos y lo que más se vendió.' },
      { texto: 'Toca «Imprimir» en un pedido para sacar otra vez su recibo.' },
    ],
  },
  {
    titulo: 'Equipo',
    para: 'Crear a las personas y decidir quién puede entrar.',
    ruta: /^\/usuarios$/,
    secciones: ['usuarios'],
    pasos: [
      { texto: 'Escribe el nombre, elige qué puede hacer y toca «Crear y generar código».' },
      { texto: 'Toca los puntos «••••» para ver el código y díctaselo solo a esa persona.' },
      { texto: 'Cuando termine su turno, toca «Quitar acceso». Al día siguiente, «Dar acceso».' },
    ],
    ojo: [
      { texto: 'Si alguien más supo un código, toca «Código nuevo». El anterior deja de servir.' },
    ],
  },
  {
    titulo: 'Mis entregas',
    para: 'Ver los pedidos que te asignaron, entregarlos y cobrar.',
    ruta: /^\/mi-ruta(\/\d+)?$/,
    secciones: ['mi-ruta'],
    pasos: [
      { texto: 'Antes de salir, abre «Ver el pedido completo» y compara con lo que hay en la bolsa.' },
      { texto: 'Al salir, toca «Voy en camino» si el pedido todavía no dice «En camino».' },
      { texto: 'Toca «Cómo llegar» para abrir la ruta en Google Maps. Si el punto no coincide con la dirección escrita, llama al cliente.' },
      { texto: 'Donde el cliente, mira cuánto debes recibir. Si dice «No cobrar nada», solo entrega y toca «Entregado».' },
      { texto: 'Si debes cobrar, toca «Entregar y recibir dinero» o «Entregar y cobrar», elige cómo te pagó y confirma solo cuando tengas el dinero.' },
      { texto: 'Si te paga por Nequi, Bre-B o transferencia, revisa que haya llegado y sube la foto en «Ver el pedido completo».' },
      { texto: 'Al volver, entrega en caja el valor que dice «Efectivo que debes entregar». Ya tiene descontados tus domicilios.' },
    ],
    ojo: [
      { texto: 'El efectivo queda a tu nombre hasta que caja lo reciba. Mira que tu cuenta baje cuando lo entregues.' },
      { texto: 'Si te da una parte en efectivo y otra por Nequi, usa «Me dio solo una parte».' },
    ],
  },
  {
    titulo: 'Imprimir la comanda',
    para: 'El papel que recibe cocina.',
    ruta: /^\/pedido\/\d+\/comanda$/,
    secciones: ['mesas', 'llevar', 'domicilios'],
    pasos: [
      { texto: 'La ventana de impresión se abre sola. Elige la impresora y confirma.' },
      { texto: 'Si no se abrió, toca «Imprimir».' },
    ],
  },
  {
    titulo: 'Imprimir el recibo',
    para: 'La cuenta o el recibo del cliente.',
    ruta: /^\/pedido\/\d+\/recibo$/,
    secciones: ['cobrar'],
    pasos: [{ texto: 'Toca «Imprimir» y elige la impresora.' }],
  },
];
