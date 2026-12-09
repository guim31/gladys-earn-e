// -----------------------------------------------------------------------------
// Every text the container sends to Gladys, in the four languages of its
// interface (German says "du", Spanish "usted").
// -----------------------------------------------------------------------------

/** The text of a multi-language object in `language`, English otherwise. */
export const pick = (texts, language) => texts[language] ?? texts.en;

/** A failure shown in red: Gladys displays what a handler throws in red, what it returns in green. */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

export const INIT_FAILED = {
  en: 'Initialization failed, check the integration logs.',
  fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
  de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
  es: 'La inicialización ha fallado, consulte los registros de la integración.',
};

export const CONNECTION_TEXT = {
  noMeter: {
    en: 'No EARN-E frame heard yet on UDP port 16121: check that the dongle is on the same network as Gladys.',
    fr: "Aucune trame EARN-E reçue pour l'instant sur le port UDP 16121 : vérifiez que le module est sur le même réseau que Gladys.",
    de: 'Noch kein EARN-E-Telegramm auf UDP-Port 16121 empfangen: Prüfe, ob der Dongle im selben Netz wie Gladys ist.',
    es: 'Todavía no se ha recibido ninguna trama EARN-E en el puerto UDP 16121: compruebe que el módulo está en la misma red que Gladys.',
  },
  offline: {
    en: 'No EARN-E meter heard for a while: check its Wi-Fi and its power supply.',
    fr: 'Aucun compteur EARN-E entendu depuis un moment : vérifiez son Wi-Fi et son alimentation.',
    de: 'Seit einer Weile kein EARN-E-Zähler gehört: Prüfe sein WLAN und seine Stromversorgung.',
    es: 'No se oye ningún medidor EARN-E desde hace un rato: compruebe su Wi-Fi y su alimentación.',
  },
  wrongAddress: {
    en: 'EARN-E frames arrive, but none from the address set in the configuration.',
    fr: "Des trames EARN-E arrivent, mais aucune de l'adresse indiquée dans la configuration.",
    de: 'EARN-E-Telegramme kommen an, aber keines von der in der Konfiguration eingetragenen Adresse.',
    es: 'Llegan tramas EARN-E, pero ninguna de la dirección indicada en la configuración.',
  },
  invalidAddress: {
    en: 'The meter address is not a valid IPv4 address (e.g. 192.168.1.50): every meter is listened to.',
    fr: "L'adresse du compteur n'est pas une adresse IPv4 valide (ex. 192.168.1.50) : tous les compteurs sont écoutés.",
    de: 'Die Zähleradresse ist keine gültige IPv4-Adresse (z. B. 192.168.1.50): Alle Zähler werden abgehört.',
    es: 'La dirección del medidor no es una dirección IPv4 válida (p. ej. 192.168.1.50): se escuchan todos los medidores.',
  },
  captureRefused: {
    en: 'Gladys refuses to listen on UDP port 16121 for the integration: reinstall it and accept the network request.',
    fr: "Gladys refuse d'écouter le port UDP 16121 pour l'intégration : réinstallez-la et acceptez la demande réseau.",
    de: 'Gladys verweigert das Abhören von UDP-Port 16121 für die Integration: Installiere sie neu und akzeptiere die Netzwerkanfrage.',
    es: 'Gladys se niega a escuchar el puerto UDP 16121 para la integración: reinstálela y acepte la solicitud de red.',
  },
  captureUnsupported: {
    en: 'This Gladys cannot listen to network broadcasts for an integration: update Gladys (5.2 or later).',
    fr: 'Ce Gladys ne sait pas écouter les diffusions réseau pour une intégration : mettez Gladys à jour (5.2 ou plus).',
    de: 'Dieses Gladys kann keine Netzwerk-Broadcasts für eine Integration abhören: Aktualisiere Gladys (5.2 oder neuer).',
    es: 'Este Gladys no puede escuchar las difusiones de red para una integración: actualice Gladys (5.2 o posterior).',
  },
  captureFailed: {
    en: 'Listening to the network through Gladys fails: see the integration logs.',
    fr: "L'écoute du réseau par Gladys échoue : consultez les logs de l'intégration.",
    de: 'Das Abhören des Netzes über Gladys schlägt fehl: Sieh dir die Protokolle der Integration an.',
    es: 'La escucha de la red a través de Gladys falla: consulte los registros de la integración.',
  },
};

export const ACTION_TEXT = {
  unknownDevice: {
    en: 'This device is not an EARN-E meter of the integration.',
    fr: "Cet appareil n'est pas un compteur EARN-E de l'intégration.",
    de: 'Dieses Gerät ist kein EARN-E-Zähler der Integration.',
    es: 'Este dispositivo no es un medidor EARN-E de la integración.',
  },
  noIndex: {
    en: 'No index received from this meter yet today: try again in a minute.',
    fr: "Aucun index reçu de ce compteur aujourd'hui pour l'instant : réessayez dans une minute.",
    de: 'Heute noch kein Zählerstand von diesem Zähler empfangen: Versuch es in einer Minute erneut.',
    es: 'Todavía no se ha recibido ningún índice de este medidor hoy: inténtelo de nuevo en un minuto.',
  },
  noneHeard: {
    en: 'No EARN-E meter heard in {s} s. Check that the dongle is on the same network as Gladys, and the address set in the configuration.',
    fr: "Aucun compteur EARN-E entendu en {s} s. Vérifiez que le module est sur le même réseau que Gladys, et l'adresse indiquée dans la configuration.",
    de: 'In {s} s kein EARN-E-Zähler gehört. Prüfe, ob der Dongle im selben Netz wie Gladys ist, und die Adresse in der Konfiguration.',
    es: 'No se ha oído ningún medidor EARN-E en {s} s. Compruebe que el módulo está en la misma red que Gladys, y la dirección indicada en la configuración.',
  },
};

const PHASE_TEXT = {
  1: { en: 'single-phase', fr: 'monophasé', de: 'einphasig', es: 'monofásico' },
  3: { en: 'three-phase', fr: 'triphasé', de: 'dreiphasig', es: 'trifásico' },
};
const GAS_TEXT = { en: 'gas', fr: 'gaz', de: 'Gas', es: 'gas' };
const WAITING_TEXT = {
  en: 'indexes not received yet',
  fr: 'index pas encore reçus',
  de: 'Zählerstände noch nicht empfangen',
  es: 'índices aún no recibidos',
};

export const SEARCH_TEXT = {
  en: { heard: (n) => `${n} EARN-E meter(s) heard: `, at: 'at' },
  fr: { heard: (n) => `${n} compteur(s) EARN-E entendu(s) : `, at: 'à' },
  de: { heard: (n) => `${n} EARN-E-Zähler gehört: `, at: 'unter' },
  es: { heard: (n) => `${n} medidor(es) EARN-E oído(s): `, at: 'en' },
};

/**
 * The report of the "Listen for meters" action, in every language.
 * @param {Array<{ serial: string, address: string, model: string|null,
 *   firmware: string|null, phases: number, gas: boolean, complete: boolean }>} meters
 */
export function searchMessage(meters) {
  const message = {};
  for (const language of Object.keys(SEARCH_TEXT)) {
    const words = SEARCH_TEXT[language];
    const parts = meters.map((meter) => {
      const details = [meter.model ?? 'P1 Meter'];
      if (meter.firmware) {
        details.push(meter.firmware);
      }
      if (meter.complete) {
        details.push(pick(PHASE_TEXT[meter.phases] ?? PHASE_TEXT[1], language));
        if (meter.gas) {
          details.push(pick(GAS_TEXT, language));
        }
      } else {
        details.push(pick(WAITING_TEXT, language));
      }
      return `${meter.serial.slice(-4)} ${words.at} ${meter.address} (${details.join(', ')})`;
    });
    message[language] = `${words.heard(meters.length)}${parts.join('; ')}.`.slice(0, 400);
  }
  return message;
}

/** Replace `{s}` in every language. */
export function fill(text, values) {
  return Object.fromEntries(
    Object.entries(text).map(([language, value]) => [
      language,
      value.replace(/\{(\w+)\}/g, (match, key) => String(values[key] ?? match)),
    ]),
  );
}
