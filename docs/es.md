# Electric Kiwi

Cuenta Electric Kiwi para Gladys Assistant: saldo, consumo y franja Hour of Power. Solo Nueva Zelanda, acceso en la nube.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Electric Kiwi** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

La integración lee su cuenta mediante la API en la nube de Electric Kiwi (solo Nueva Zelanda). La pantalla de autorización necesita un navegador, así que la hace usted una vez:

1. Cree una aplicación en el portal de desarrolladores de Electric Kiwi y anote su **id de cliente** y su **secreto de cliente**.
2. Ejecute una vez el flujo OAuth «authorization code» y guarde el **token de actualización** obtenido.
3. En la pestaña **Configuración**, pegue los tres valores y haga clic en **Probar la conexión**.

Otros ajustes: el **umbral de saldo bajo** (NZD) del disparador `balance_low` y el **intervalo de actualización** (5 minutos como mínimo, 30 por defecto). Electric Kiwi renueva el token en cada uso: la integración guarda el último en su propio almacenamiento. Pegue uno nuevo si se revoca el acceso. Los secretos nunca se escriben en los registros.

## Uso

Se crea un único dispositivo **Electric Kiwi** con: saldo (NZD), consumo de hoy (kWh), inicio y fin de la franja Hour of Power y fecha de la próxima factura. Añádalo a sus paneles y escenas como cualquier dispositivo.

## Escenas y paneles

**Disparadores**

- _Franja Hour of Power modificada_: variables `start` y `end`.
- _Saldo bajo_: se activa cuando el saldo baja del umbral; variables `balance` y `threshold`.

**Acciones**

- _Actualizar la cuenta_: salidas `balance` y `consumption`.
- _Elegir la franja Hour of Power_: elige la hora de inicio (de media en media hora); salida `slot`.

**Widget**: _Electric Kiwi_ muestra el saldo, el consumo de hoy, la franja Hour of Power, la próxima factura y un botón de actualización.

## Límites

Las rutas y respuestas de la API se escribieron según la API pública de Electric Kiwi y las pruebas automáticas (sin red) no pudieron comprobarlas con una cuenta real. Si un valor queda vacío, abra una incidencia con los registros de la integración (sin secretos).

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-electric-kiwi/issues).
