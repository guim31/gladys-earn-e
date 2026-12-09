# EARN-E P1

Lee el monitor de energía P1 [EARN-E](https://earn-e.com) en su red local: la
potencia que toma de la red y la que le devuelve, los índices de cada tarifa,
la tensión y la corriente de cada fase, y el contador de gas si lo hay. Sin
nube, sin cuenta.

> **Desarrollada sin el hardware: sus comentarios son bienvenidos.** La
> integración sigue las tramas documentadas por las bibliotecas libres de
> EARN-E; se ha probado con tramas simuladas, no con un módulo real. Cuéntenos
> en el foro de Gladys cómo funciona con el suyo.

## Qué necesita

- Un módulo EARN-E conectado al puerto P1 de su contador inteligente (Países
  Bajos, Bélgica, Luxemburgo…) y a su Wi-Fi.
- Gladys **5.2 o posterior**, instalado de forma estándar, en la **red del
  host** (`--network host`, como la instalación oficial). El módulo solo
  _difunde_ sus medidas (puerto UDP 16121): Gladys las escucha para la
  integración, lo que solo es posible desde la red del host.
- El módulo en la **misma red** que Gladys: una difusión no atraviesa un
  router, ni una VLAN, ni un Wi-Fi de invitados.

No confundir con las integraciones HomeWizard, P1 Monitor y DSMR Reader: leen
otros lectores P1, a través de su API HTTP. El EARN-E no tiene API que
consultar: envía sus tramas a toda la red.

## Instalación

1. Instale la integración desde la tienda (o **Integraciones → Instalar desde
   GitHub**, `https://github.com/guim31/gladys-earn-e`) y **acepte la
   solicitud de red**: Gladys escuchará el puerto UDP 16121 para ella.
2. En un minuto (el módulo envía sus índices una vez por minuto), el medidor
   aparece en la pestaña **Descubrir**: añádalo.
3. Opcional, en la pestaña **Configuración**:
   - **Dirección IP del medidor**: solo se usan las tramas de esta dirección.
     Vacío (por defecto): todos los EARN-E oídos en la red. Útil cuando el
     módulo de un vecino comparte la red.
   - **Actualización de la potencia**: frecuencia de actualización de la
     potencia en Gladys, de 5 a 30 segundos (10 por defecto). Los índices y
     el gas siguen al medidor.
   - **Sin conexión tras**: sin ninguna trama durante este tiempo (1 minuto
     por defecto), el medidor se considera sin conexión.
   - **Idioma de los nombres de las funciones**, usado al añadir un medidor.
4. El botón **Escuchar los medidores EARN-E** espera hasta un minuto y
   enumera los medidores oídos (dirección, firmware, fases, gas).

## Los dispositivos en Gladys

Un dispositivo por módulo, llamado `EARN-E P1` seguido del final de su número
de serie. Sus funciones siguen a su medidor:

| Función                          | Unidad | Actualización                      |
| -------------------------------- | ------ | ---------------------------------- |
| Potencia importada, exportada    | W      | en cada actualización              |
| Índice importación / exportación | kWh    | aproximadamente una vez por minuto |
| Índice por tarifa (T1, T2)       | kWh    | aproximadamente una vez por minuto |
| Tensión, corriente por fase      | V, A   | una vez por minuto                 |
| Gas (con un contador de gas)     | m³     | cuando el contador lo actualiza    |
| Señal Wi-Fi (de 0 a 100)         |        | una vez por minuto                 |

Un medidor monofásico tiene una tensión y una corriente, un medidor sin gas
ninguna función de gas. El índice de importación total alimenta el
seguimiento de energía de Gladys. El indicador de conexión del dispositivo
pasa a «inalcanzable» cuando el medidor deja de emitir.

## Widget del panel

El widget **Potencia en directo** muestra el intercambio con la red en un
indicador (importación a la derecha, exportación a la izquierda), las
potencias importada y exportada en directo, la energía importada y exportada
hoy y el gas del día, la tensión y la corriente de cada fase, y si el medidor
sigue emitiendo. Cada bloque se puede ocultar en los ajustes del widget.

## Escenas

### Disparadores

- **El medidor EARN-E deja de emitir**: ninguna trama durante el tiempo
  elegido en la configuración (corte de Wi-Fi o de corriente). **El medidor
  EARN-E vuelve a emitir** cuando vuelven las tramas.
- **Empieza el excedente solar**: la potencia enviada a la red se mantiene por
  encima de un umbral (de 100 W a 5 kW) durante 2 minutos. **Termina el
  excedente solar**: tras un excedente, se mantiene por debajo de ese umbral
  (menos un margen del 10 %) durante 2 minutos. Esta espera evita que una nube
  pasajera conmute sus aparatos cada minuto. La escena puede leer `power` y
  `threshold`.

### Acciones

- **Leer la energía de hoy**: la energía importada y exportada desde
  medianoche, el gas del día y la potencia actual, para las acciones
  siguientes (un mensaje diario, por ejemplo). Falla mientras no se haya
  recibido ningún índice hoy. El primer día, cuenta desde el arranque de la
  integración.

## Solución de problemas

- **Ningún medidor en Descubrir**: compruebe que el módulo está conectado a la
  misma red que Gladys, que Gladys funciona en la red del host y que la
  solicitud de red se aceptó en la instalación. El estado de la pantalla de
  configuración indica lo que falta.
- **«Gladys se niega a escuchar el puerto UDP 16121»**: reinstale la
  integración y acepte la solicitud de red.
- **«Actualice Gladys»**: escuchar las difusiones de red para una integración
  requiere Gladys 5.2.
- Registros: `LOG_LEVEL=debug` muestra cada escucha.

## Límites

- Solo lo que difunde el módulo: ni tarifa en curso, ni registro de cortes,
  ni contador de agua.
- La energía del día parte del primer índice oído después de medianoche: si
  Gladys estaba parado a medianoche, parte más tarde.
- Una trama solo se oye mientras Gladys escucha: la integración pide una
  escucha tras otra, una trama que cae entre dos se pierde (la siguiente llega
  un segundo después).
