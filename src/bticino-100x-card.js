/**
 * BTicino Classe 100X/300X card for Home Assistant.
 *
 * Two layouts, same data:
 *   layout: panel   - a native tile card with the intercom drawn beside it (default)
 *   layout: device  - the drawing leads, its own keys are the controls
 *
 * Every colour comes from a Home Assistant theme token, so the card follows
 * light, dark and custom themes without a single hard-coded value.
 */

import { entityOwnName } from './shared/entity-name.js';
import { BticinoCallSession, CALL_STATE, isChromium } from './shared/webrtc.js';
import { syncCallAudio } from './shared/call-audio.js';
import { VERSION } from './shared/version.js';

const CARD_TYPE = 'bticino-100x-card';
const EDITOR_TYPE = 'bticino-100x-card-editor';
const DOMAIN = 'bticino_intercom';

/* ------------------------------------------------------------------ strings */

const STRINGS = {
  en: {
    idle: 'Idle',
    ringing: 'Incoming call',
    talking: 'Call in progress',
    unavailable: 'Unavailable',
    open_door: 'Open',
    light: 'Stair light',
    reject: 'Reject',
    live: 'Live',
    answer: 'Answer',
    opening: 'Opening',
    door_open: 'Open',
    last_call: 'Last call',
    calls: 'Calls',
    answered: 'answered',
    missed: 'missed',
    never: 'No calls yet',
    recent: 'Recent calls',
    no_device: 'Pick a BTicino intercom in the card settings.',
    no_entities: 'No BTicino entities found for this device.',
    standby: 'Standby',
    close: 'Close',
    call_answered: 'Answered',
    call_missed: 'Missed',
    call_open: 'Call',
    call_home: 'Call home',
    show_all: 'Show all',
    live_now: 'Live',
    audio_only: 'Audio only',
    hang_up: 'Hang up',
    connecting: 'Connecting',
    reconnecting: 'Reconnecting',
    call_failed: 'Call failed',
    mic_on: 'Microphone on',
    mic_off: 'Microphone off',
    call_over: 'The call is over',
    video_elsewhere: 'The video was opened on another screen',
    mic_denied: 'The browser refused the microphone',
    mic_insecure: 'The microphone needs a secure connection: open Home Assistant over https',
    sound_on: 'Sound on',
    sound_off: 'Sound off',
    mic: 'Microphone',
    sound: 'Audio',
    tap_for_audio: 'Tap for audio and mic',
    browser_warning: 'Chrome or another Chromium browser is needed for audio and video.',
  },
  it: {
    idle: 'A riposo',
    ringing: 'Chiamata in arrivo',
    talking: 'Conversazione in corso',
    unavailable: 'Non disponibile',
    open_door: 'Apri',
    light: 'Luce scale',
    reject: 'Rifiuta',
    live: 'Guarda',
    answer: 'Rispondi',
    opening: 'Apertura',
    door_open: 'Aperta',
    last_call: 'Ultima chiamata',
    calls: 'Chiamate',
    answered: 'risposte',
    missed: 'perse',
    never: 'Nessuna chiamata',
    recent: 'Chiamate recenti',
    no_device: 'Scegli un citofono BTicino nelle impostazioni della card.',
    no_entities: 'Nessuna entità BTicino trovata per questo dispositivo.',
    standby: 'A riposo',
    close: 'Chiudi',
    call_answered: 'Risposta',
    call_missed: 'Persa',
    call_open: 'Chiamata',
    call_home: 'Chiama casa',
    show_all: 'Visualizza tutte',
    live_now: 'In diretta',
    audio_only: 'Solo audio',
    hang_up: 'Riaggancia',
    connecting: 'Connessione in corso',
    reconnecting: 'Riconnessione',
    call_failed: 'Chiamata non riuscita',
    mic_on: 'Microfono acceso',
    mic_off: 'Microfono spento',
    call_over: 'La chiamata è terminata',
    video_elsewhere: 'Il video è stato aperto su un altro schermo',
    mic_denied: 'Il browser ha negato il microfono',
    mic_insecure: 'Il microfono richiede una connessione sicura: apri Home Assistant in https',
    sound_on: 'Audio acceso',
    sound_off: 'Audio spento',
    mic: 'Microfono',
    sound: 'Audio',
    tap_for_audio: 'Tocca per audio e microfono',
    browser_warning: 'Per audio e video serve Chrome o un browser Chromium.',
  },
  fr: {
    idle: 'Au repos',
    ringing: 'Appel entrant',
    talking: 'Communication en cours',
    unavailable: 'Indisponible',
    open_door: 'Ouvrir',
    light: 'Lumiere escalier',
    reject: 'Refuser',
    live: 'Direct',
    answer: 'Répondre',
    opening: 'Ouverture',
    door_open: 'Ouverte',
    last_call: 'Dernier appel',
    calls: 'Appels',
    answered: 'repondus',
    missed: 'manques',
    never: 'Aucun appel',
    recent: 'Appels récents',
    no_device: 'Choisissez un interphone BTicino dans les réglages de la carte.',
    no_entities: 'Aucune entité BTicino pour cet appareil.',
    standby: 'Veille',
    close: 'Fermer',
    call_answered: 'Répondu',
    call_missed: 'Manqué',
    call_open: 'Appel',
    call_home: 'Appeler la maison',
    show_all: 'Voir tout',
    live_now: 'En direct',
    audio_only: 'Audio seul',
    hang_up: 'Raccrocher',
    connecting: 'Connexion en cours',
    reconnecting: 'Reconnexion',
    call_failed: 'Appel échoué',
    mic_on: 'Micro actif',
    mic_off: 'Micro coupé',
    call_over: "L'appel est terminé",
    video_elsewhere: 'La vidéo a été ouverte sur un autre écran',
    mic_denied: 'Le navigateur a refusé le micro',
    mic_insecure: 'Le micro exige une connexion sécurisée: ouvrez Home Assistant en https',
    sound_on: 'Son actif',
    sound_off: 'Son coupé',
    mic: 'Micro',
    sound: 'Son',
    tap_for_audio: 'Appuyer pour audio et micro',
    browser_warning: 'Chrome ou un navigateur Chromium est necessaire pour l audio et la video.',
  },
  de: {
    idle: 'Bereit',
    ringing: 'Eingehender Anruf',
    talking: 'Gespräch läuft',
    unavailable: 'Nicht verfügbar',
    open_door: 'Öffnen',
    light: 'Treppenlicht',
    reject: 'Ablehnen',
    live: 'Live',
    answer: 'Annehmen',
    opening: 'Öffnet',
    door_open: 'Offen',
    last_call: 'Letzter Anruf',
    calls: 'Anrufe',
    answered: 'angenommen',
    missed: 'verpasst',
    never: 'Noch keine Anrufe',
    recent: 'Letzte Anrufe',
    no_device: 'Wähle in den Karteneinstellungen eine BTicino Sprechanlage.',
    no_entities: 'Keine BTicino Entitäten für dieses Gerät.',
    standby: 'Standby',
    close: 'Schließen',
    call_answered: 'Angenommen',
    call_missed: 'Verpasst',
    call_open: 'Anruf',
    call_home: 'Haus anrufen',
    show_all: 'Alle anzeigen',
    live_now: 'Live',
    audio_only: 'Nur Ton',
    hang_up: 'Auflegen',
    connecting: 'Verbindung wird aufgebaut',
    reconnecting: 'Neu verbinden',
    call_failed: 'Anruf fehlgeschlagen',
    mic_on: 'Mikrofon an',
    mic_off: 'Mikrofon aus',
    call_over: 'Der Anruf ist beendet',
    video_elsewhere: 'Das Video wurde auf einem anderen Bildschirm geöffnet',
    mic_denied: 'Der Browser hat das Mikrofon abgelehnt',
    mic_insecure: 'Das Mikrofon braucht eine sichere Verbindung: öffne Home Assistant über https',
    sound_on: 'Ton an',
    sound_off: 'Ton aus',
    mic: 'Mikrofon',
    sound: 'Ton',
    tap_for_audio: 'Tippen fur Ton und Mikrofon',
    browser_warning: 'Für Ton und Bild wird Chrome oder ein Chromium-Browser benötigt.',
  },
  es: {
    idle: 'En reposo',
    ringing: 'Llamada entrante',
    talking: 'Llamada en curso',
    unavailable: 'No disponible',
    open_door: 'Abrir',
    light: 'Luz escalera',
    reject: 'Rechazar',
    live: 'En vivo',
    answer: 'Responder',
    opening: 'Abriendo',
    door_open: 'Abierta',
    last_call: 'Última llamada',
    calls: 'Llamadas',
    answered: 'contestadas',
    missed: 'perdidas',
    never: 'Sin llamadas',
    recent: 'Llamadas recientes',
    no_device: 'Elige un videoportero BTicino en los ajustes de la tarjeta.',
    no_entities: 'No hay entidades BTicino para este dispositivo.',
    standby: 'Reposo',
    close: 'Cerrar',
    call_answered: 'Contestada',
    call_missed: 'Perdida',
    call_open: 'Llamada',
    call_home: 'Llamar a casa',
    show_all: 'Ver todas',
    live_now: 'En directo',
    audio_only: 'Solo audio',
    hang_up: 'Colgar',
    connecting: 'Conectando',
    reconnecting: 'Reconectando',
    call_failed: 'Llamada fallida',
    mic_on: 'Microfono activado',
    mic_off: 'Microfono apagado',
    call_over: 'La llamada ha terminado',
    video_elsewhere: 'El vídeo se ha abierto en otra pantalla',
    mic_denied: 'El navegador ha rechazado el micrófono',
    mic_insecure: 'El micrófono necesita una conexión segura: abre Home Assistant en https',
    sound_on: 'Sonido activado',
    sound_off: 'Sonido apagado',
    mic: 'Micrófono',
    sound: 'Sonido',
    tap_for_audio: 'Toca para audio y microfono',
    browser_warning: 'Para audio y video hace falta Chrome u otro navegador Chromium.',
  },
};

const EDITOR_LABELS = {
  en: {
    device_id: 'Intercom',
    name: 'Name',
    icon: 'Icon',
    color: 'Colour',
    layout: 'Layout',

    show_badges: 'Show badges',
    show_controls: 'Show buttons',
    show_history: 'Show recent calls',
    show_tabs: 'One tab per entrance',
    actions: 'Extra buttons (entity, name, icon, service)',
    auto_answer: 'Answer from notification links',
    hang_up_in_background: 'Hang up when the phone shows another app',
    appearance: 'Appearance',
    entities: 'Entities',
    camera_entity: 'Live camera',
    snapshot_entity: 'Snapshot camera',
    lock_entity: 'Door lock',
    light_entity: 'Stair light',
    layout_panel: 'Panel - a small Classe 100X above the card',
    layout_device: 'Device - the drawing is the card',
    layout_compact: 'Compact - no drawing (default)',
    layout_kiosk: 'Kiosk - full screen, for a wall tablet',
    device_size: 'Drawing size',
  },
  it: {
    device_id: 'Citofono',
    name: 'Nome',
    icon: 'Icona',
    color: 'Colore',
    layout: 'Disposizione',

    show_badges: 'Mostra i badge',
    show_controls: 'Mostra i pulsanti',
    show_history: 'Mostra le chiamate recenti',
    show_tabs: 'Una scheda per ogni ingresso',
    actions: 'Pulsanti aggiuntivi (entity, name, icon, service)',
    auto_answer: 'Rispondi dai link delle notifiche',
    hang_up_in_background: 'Riaggancia quando il telefono mostra un’altra app',
    appearance: 'Aspetto',
    entities: 'Entità',
    camera_entity: 'Telecamera live',
    snapshot_entity: 'Telecamera istantanee',
    lock_entity: 'Serratura',
    light_entity: 'Luce scale',
    layout_panel: 'Pannello - Classe 100X piccolo sopra la card',
    layout_device: 'Dispositivo - il disegno è la card',
    layout_compact: 'Compatta - senza disegno (predefinita)',
    layout_kiosk: 'Chiosco - a tutto schermo, per tablet da parete',
    device_size: 'Dimensione del citofono',
  },
};

const lang = (hass) => (hass && (hass.locale?.language || hass.language)) || 'en';
const t = (hass, key) => {
  const l = lang(hass).split('-')[0];
  return (STRINGS[l] && STRINGS[l][key]) || STRINGS.en[key] || key;
};
const te = (hass, key) => {
  const l = lang(hass).split('-')[0];
  return (EDITOR_LABELS[l] && EDITOR_LABELS[l][key]) || EDITOR_LABELS.en[key] || key;
};

/* ------------------------------------------------------------------ helpers */

const HA_COLORS = new Set([
  'primary',
  'accent',
  'red',
  'pink',
  'purple',
  'deep-purple',
  'indigo',
  'blue',
  'light-blue',
  'cyan',
  'teal',
  'green',
  'light-green',
  'lime',
  'yellow',
  'amber',
  'orange',
  'deep-orange',
  'brown',
  'light-grey',
  'grey',
  'dark-grey',
  'blue-grey',
  'black',
  'white',
  'disabled',
]);
const colorVar = (color) => (HA_COLORS.has(color) ? `var(--${color}-color)` : color);

const UNKNOWN = new Set(['unavailable', 'unknown', '', undefined, null]);
const hasValue = (stateObj) => !!stateObj && !UNKNOWN.has(stateObj.state);

function numberLocale(hass) {
  switch (hass.locale?.number_format) {
    case 'comma_decimal':
      return 'en-US';
    case 'decimal_comma':
      return 'de';
    case 'space_comma':
      return 'fr';
    case 'quote_decimal':
      return 'de-CH';
    case 'system':
      return undefined;
    default:
      return lang(hass);
  }
}

function timeZone(hass) {
  const tz = hass.locale?.time_zone;
  if (tz === 'server') return hass.config?.time_zone;
  return undefined;
}

function hour12(hass) {
  const f = hass.locale?.time_format;
  if (f === '12') return true;
  if (f === '24') return false;
  return undefined;
}

function formatTime(hass, date) {
  try {
    return new Intl.DateTimeFormat(lang(hass), {
      hour: 'numeric',
      minute: '2-digit',
      hour12: hour12(hass),
      timeZone: timeZone(hass),
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

function formatDateTime(hass, date) {
  try {
    return new Intl.DateTimeFormat(lang(hass), {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: hour12(hass),
      timeZone: timeZone(hass),
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

const REL_UNITS = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 4.35],
  ['month', 12],
  ['year', Infinity],
];

function relativeTime(hass, date) {
  let delta = (date.getTime() - Date.now()) / 1000;
  let unit = 'second';
  for (const [name, span] of REL_UNITS) {
    unit = name;
    if (Math.abs(delta) < span) break;
    delta /= span;
  }
  try {
    return new Intl.RelativeTimeFormat(lang(hass), { numeric: 'auto' }).format(Math.round(delta), unit);
  } catch {
    return formatDateTime(hass, date);
  }
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fireEvent(node, type, detail) {
  node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}

/* --------------------------------------------------------------- resolution */

const ENTITY_CATEGORIES = { 1: 'config', 2: 'diagnostic' };
const categoryOf = (entry) => ENTITY_CATEGORIES[entry.entity_category] || entry.entity_category || null;

/**
 * The integration names its entities instead of using translation keys, so
 * entities are recognised by domain, device class and the attributes each one
 * is the only to carry. Renaming an entity in the UI keeps the card working.
 */
function resolveEntities(hass, deviceId) {
  const found = {
    locks: [],
    lights: [],
    doorbells: [],
    liveCameras: [],
    busy: null,
    event: null,
    callHome: null,
    openEntrance: null,
    snapshot: null,
    lastCall: null,
    lastEvent: null,
    calls: null,
    wifi: null,
    websocket: null,
    all: [],
  };

  for (const entry of Object.values(hass.entities || {})) {
    if (entry.platform !== DOMAIN) continue;
    if (deviceId && entry.device_id !== deviceId) continue;
    if (entry.hidden) continue;
    const id = entry.entity_id;
    const stateObj = hass.states[id];
    if (!stateObj) continue;
    if (stateObj.attributes.restored) continue;
    found.all.push(id);

    const domain = id.split('.')[0];
    const attrs = stateObj.attributes;
    const deviceClass = attrs.device_class;
    const diagnostic = categoryOf(entry) === 'diagnostic';

    switch (domain) {
      case 'lock':
        found.locks.push(id);
        break;
      case 'light':
        found.lights.push(id);
        break;
      case 'event':
        found.event = found.event || id;
        break;
      case 'button':
        // the integration's only one: it opens the entrance that calls
        found.openEntrance = found.openEntrance || id;
        break;
      case 'binary_sensor':
        if (deviceClass === 'sound') found.doorbells.push(id);
        else if (deviceClass === 'occupancy') found.busy = found.busy || id;
        break;
      case 'camera': {
        const streams = (attrs.supported_features || 0) & 2;
        if (!streams) found.snapshot = found.snapshot || id;
        else if (attrs.icon === 'mdi:phone-classic') found.callHome = found.callHome || id;
        else found.liveCameras.push(id);
        break;
      }
      case 'sensor':
        if (attrs.answered !== undefined && attrs.missed !== undefined) found.calls = found.calls || id;
        else if (deviceClass === 'signal_strength') found.wifi = found.wifi || id;
        else if (deviceClass === 'enum') found.websocket = found.websocket || id;
        else if (deviceClass === 'timestamp' && !diagnostic) found.lastCall = found.lastCall || id;
        else if (!deviceClass && !diagnostic) found.lastEvent = found.lastEvent || id;
        break;
      default:
        break;
    }
  }
  found.units = buildUnits(hass, found);
  return found;
}

/**
 * Group the entities of each external unit.
 *
 * Every entity of a home shares the bridge device, so the only thing that
 * says which entrance a camera or a doorbell belongs to is the module_id
 * attribute. Integrations older than that one do not publish it: there the
 * card falls back to a single unit, which is what it did before, and a home
 * with one entrance - nearly all of them - behaves the same either way.
 */
function buildUnits(hass, found) {
  const moduleOf = (entityId) => hass.states[entityId]?.attributes?.module_id || null;
  const pairable = found.liveCameras.some(moduleOf) && found.doorbells.some(moduleOf);
  if (!pairable) {
    const camera = found.liveCameras[0] || null;
    const doorbell = found.doorbells[0] || null;
    if (!camera && !doorbell) return [];
    return [{ moduleId: null, camera, doorbell, name: entityOwnName(hass, camera || doorbell) }];
  }

  const units = new Map();
  const slot = (key, moduleId) => {
    if (!units.has(key)) units.set(key, { moduleId, camera: null, doorbell: null, name: null });
    return units.get(key);
  };
  for (const camera of found.liveCameras) {
    const moduleId = moduleOf(camera);
    const unit = slot(moduleId || `camera:${camera}`, moduleId);
    unit.camera = unit.camera || camera;
  }
  for (const doorbell of found.doorbells) {
    const moduleId = moduleOf(doorbell);
    const unit = slot(moduleId || `doorbell:${doorbell}`, moduleId);
    unit.doorbell = unit.doorbell || doorbell;
  }
  for (const unit of units.values()) {
    // the camera is named after the unit; the doorbell after its lock
    unit.name = entityOwnName(hass, unit.camera) || entityOwnName(hass, unit.doorbell);
  }
  return [...units.values()];
}

/** Override an automatic pick with one the user set in the config. */
function applyOverrides(hass, found, config) {
  if (config.camera_entity) found.liveCameras = [config.camera_entity];
  if (config.snapshot_entity) found.snapshot = config.snapshot_entity;
  if (config.lock_entity) found.locks = [].concat(config.lock_entity);
  if (config.light_entity) found.lights = [].concat(config.light_entity);
  if (config.camera_entity) found.units = buildUnits(hass, found);
  return found;
}

/* ------------------------------------------------------- the 100X, in paths */

/* Material Design Icons, the set Home Assistant ships, drawn in a 24x24 box. */
const MDI = {
  star: 'M12,15.39L8.24,17.66L9.23,13.38L5.91,10.5L10.29,10.13L12,6.09L13.71,10.13L18.09,10.5L14.77,13.38L15.76,17.66M22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27L18.18,21L16.54,13.97L22,9.24Z',
  key: 'M7,14A2,2 0 0,1 5,12A2,2 0 0,1 7,10A2,2 0 0,1 9,12A2,2 0 0,1 7,14M12.65,10C11.83,7.67 9.61,6 7,6A6,6 0 0,0 1,12A6,6 0 0,0 7,18C9.61,18 11.83,16.33 12.65,14H17V18H21V14H23V10H12.65Z',
  eye: 'M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z',
  phone:
    'M6.62,10.79C8.06,13.62 10.38,15.94 13.21,17.38L15.41,15.18C15.69,14.9 16.08,14.82 16.43,14.93C17.55,15.3 18.75,15.5 20,15.5A1,1 0 0,1 21,16.5V20A1,1 0 0,1 20,21A17,17 0 0,1 3,4A1,1 0 0,1 4,3H7.5A1,1 0 0,1 8.5,4C8.5,5.25 8.7,6.45 9.07,7.57C9.18,7.92 9.1,8.31 8.82,8.59L6.62,10.79Z',
  phoneHangup:
    'M12,9C10.4,9 8.85,9.25 7.4,9.72V12.82C7.4,13.22 7.17,13.56 6.84,13.72C5.86,14.21 4.97,14.84 4.17,15.57C4,15.75 3.75,15.86 3.5,15.86C3.2,15.86 2.95,15.74 2.77,15.56L0.29,13.08C0.11,12.9 0,12.65 0,12.38C0,12.1 0.11,11.85 0.29,11.67C3.34,8.77 7.46,7 12,7C16.54,7 20.66,8.77 23.71,11.67C23.89,11.85 24,12.1 24,12.38C24,12.65 23.89,12.9 23.71,13.08L21.23,15.56C21.05,15.74 20.8,15.86 20.5,15.86C20.25,15.86 20,15.75 19.83,15.57C19.03,14.84 18.14,14.21 17.16,13.72C16.83,13.56 16.6,13.22 16.6,12.82V9.72C15.15,9.25 13.6,9 12,9Z',
  wifi: 'M12,21L15.6,16.2C14.6,15.45 13.35,15 12,15C10.65,15 9.4,15.45 8.4,16.2L12,21M12,3C7.95,3 4.21,4.34 1.2,6.6L3,9C5.5,7.12 8.62,6 12,6C15.38,6 18.5,7.12 21,9L22.8,6.6C19.79,4.34 16.05,3 12,3M12,9C9.3,9 6.81,9.89 4.8,11.4L6.6,13.8C8.1,12.67 9.97,12 12,12C14.03,12 15.9,12.67 17.4,13.8L19.2,11.4C17.19,9.89 14.7,9 12,9Z',
  bell: 'M12,22A2,2 0 0,0 14,20H10A2,2 0 0,0 12,22M18,16V11C18,7.93 16.36,5.36 13.5,4.68V4A1.5,1.5 0 0,0 12,2.5A1.5,1.5 0 0,0 10.5,4V4.68C7.63,5.36 6,7.92 6,11V16L4,18V19H20V18L18,16M16,17H8V11C8,8.52 9.51,6.5 12,6.5C14.49,6.5 16,8.52 16,11V17Z',
};

/* The bticino wordmark, 111x24, drawn in one neutral colour. */
const BTICINO_LOGO = [
  'M8.18171 11.1339V18.3913H11.8269V11.1339H8.18171ZM15.8338 6.03623H8.19816V0.5H0.529663V23.489H15.8338C17.8509 23.489 19.4899 21.8556 19.4899 19.8439V9.68684C19.4899 7.67517 17.8509 6.03623 15.8338 6.03623Z',
  'M99.1896 11.1339V18.3913H102.829V11.1339H99.1896ZM106.82 6.04171H95.1991C93.1874 6.04171 91.554 7.67517 91.554 9.69233V19.8439C91.554 21.8556 93.1874 23.4945 95.1991 23.4945H106.82C108.831 23.4945 110.47 21.8556 110.47 19.8439V9.69233C110.47 7.67517 108.831 6.04171 106.82 6.04171Z',
  'M53.1786 18.3968H49.5335V11.1394H53.1786L53.1951 13.7595H60.8033V9.69781C60.8033 7.68613 59.1753 6.05267 57.1581 6.05267H45.5375C43.5204 6.05267 41.8924 7.68613 41.8924 9.69781V19.8549C41.8924 21.8665 43.5204 23.5 45.5375 23.5H57.1581C59.1753 23.5 60.8033 21.8665 60.8033 19.8549V15.7877H53.1951L53.1786 18.4078V18.3968Z',
  'M62.201 6.04719H69.8586V23.489H62.201V6.04719Z',
  'M32.8481 6.04171H40.4946V23.489H32.8481V6.04171Z',
  'M31.7463 6.04171H28.5506V0.510963H20.8712V19.8603C20.8712 21.872 22.5046 23.5 24.5163 23.5H31.7463V18.5448H28.5506V10.8763H31.7463V6.03622V6.04171Z',
  'M78.859 23.489V11.1339H82.5042V23.489H90.1343V9.68684C90.1343 7.67517 88.5063 6.04171 86.4892 6.04171H71.2289V23.489H78.859Z',
];

/** The wordmark centred on x, scaled to the given width in viewBox units. */
const brandMark = (cx, cy, width) => {
  const k = width / 111;
  return (
    `<g class="bt-brand" transform="translate(${cx - width / 2} ${cy - (24 * k) / 2}) scale(${k})">` +
    BTICINO_LOGO.map((d) => `<path d="${d}"/>`).join('') +
    `</g>`
  );
};

/** Place a 24x24 icon path at (x, y) with a given glyph height. */
const glyph = (path, x, y, size, extra = '') => {
  const k = size / 24;
  return `<path class="bt-glyph" transform="translate(${x} ${y}) scale(${k}) translate(-12 -12)" d="${path}" ${extra}/>`;
};

/** The braille-style key markers under the display: 1, 2, 3 and 4 dots. */
function keyMarkers() {
  const groups = [
    { x: 41, dots: [[0, 0]] },
    {
      x: 79,
      dots: [
        [-2.4, 0],
        [2.4, 0],
      ],
    },
    {
      x: 118,
      dots: [
        [-2.4, -2.4],
        [2.4, -2.4],
        [-2.4, 2.4],
      ],
    },
    {
      x: 157,
      dots: [
        [-2.4, -2.4],
        [2.4, -2.4],
        [-2.4, 2.4],
        [2.4, 2.4],
      ],
    },
  ];
  return groups
    .map((g) =>
      g.dots.map(([dx, dy]) => `<circle class="bt-dot" cx="${g.x + dx}" cy="${135 + dy}" r="1.15"/>`).join(''),
    )
    .join('');
}

/**
 * The Classe 100X monitor, at the proportions of the real one: glossy bezel
 * with the display, the four key markers, the three touch keys and the
 * answer / hang-up bar under the brand line.
 */
function deviceSvg(interactive) {
  const key = (cls, label, inner) =>
    interactive
      ? `<g class="bt-key ${cls}" data-key="${cls}" role="button" tabindex="0" aria-label="${label}"><rect class="bt-hit" x="-16" y="-14" width="32" height="28" rx="10"/>${inner}</g>`
      : `<g class="bt-key ${cls}">${inner}</g>`;

  return `
<svg viewBox="0 0 200 200" role="img" aria-hidden="${interactive ? 'false' : 'true'}" focusable="false">
  <rect class="bt-body" x="1" y="1" width="198" height="198" rx="15"/>
  <rect class="bt-halo" x="1" y="1" width="198" height="198" rx="15"/>

  <rect class="bt-cam" x="91" y="11" width="18" height="5" rx="2.5"/>
  <rect class="bt-bezel" x="19" y="14" width="162" height="112" rx="5"/>

  <rect class="bt-screen-base" x="34" y="27" width="133" height="79" rx="2"/>

  <g transform="translate(189 93)">${glyph(MDI.wifi, 0, 0, 11)}</g>
  <g class="bt-bell" transform="translate(189 112)">${glyph(MDI.bell, 0, 0, 11)}</g>

  ${keyMarkers()}

  <g transform="translate(61 151)">${key('bt-star', '', glyph(MDI.star, 0, 0, 14))}</g>
  <g transform="translate(100 151)">${key('bt-lock', '', `<g transform="scale(-1 1)">${glyph(MDI.key, 0, 0, 14)}</g>`)}</g>
  <g transform="translate(139 151)">${key('bt-eye', '', glyph(MDI.eye, 0, 0, 14))}</g>

  <circle class="bt-dot" cx="100" cy="161" r="0.7"/>
  <circle class="bt-dot" cx="100" cy="163.5" r="0.7"/>
  <circle class="bt-dot" cx="100" cy="166" r="0.7"/>

  <line class="bt-split" x1="1" y1="169" x2="199" y2="169"/>

  <g transform="translate(26 184)">${key('bt-answer', '', glyph(MDI.phone, 0, 0, 16))}</g>
  ${brandMark(100, 184, 30)}
  <g transform="translate(174 184)">${key('bt-hangup', '', glyph(MDI.phoneHangup, 0, 0, 16))}</g>
</svg>`;
}

/* -------------------------------------------------------------------- style */

// a button's name beside its icon instead of under it
const NAME_BESIDE = '--button-flow: row; --button-pack: center; --button-font: var(--ha-font-size-m, 14px);';

const STYLE = `
:host {
  display: block;
  --tile-color: var(--state-inactive-color, #9e9e9e);
  --radius: var(--ha-card-features-border-radius, var(--ha-border-radius-lg, 12px));
  /* A powered-off display is dark in any theme; a theme can still override it. */
  --bt-screen: var(--bticino-screen-color, #0d1116);
}
ha-card { height: 100%; overflow: hidden; }
/* the kiosk fills its view, so the host has to carry a height of its own */
:host([data-layout='kiosk']) { height: 100%; }
.card {
  display: flex;
  flex-direction: column;
  gap: var(--ha-space-3, 12px);
  padding: var(--ha-space-4, 16px);
  container-type: inline-size;
  font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif);
  color: var(--primary-text-color);
  -webkit-font-smoothing: antialiased;
}
button {
  font: inherit; color: inherit; background: none; border: none;
  margin: 0; padding: 0; cursor: pointer;
}
button:disabled { cursor: not-allowed; }

/* --- tile header ------------------------------------------------------- */
.head {
  display: flex; align-items: center; gap: 10px;
  /* no extra padding: the header's top edge lines up with the side margins */
  min-height: 36px; padding: 0;
  cursor: pointer; outline: none;
  border-radius: var(--ha-card-border-radius, 12px);
}
.head:focus-visible { box-shadow: inset 0 0 0 2px var(--tile-color); }
.tile-icon {
  position: relative; flex: none; width: 36px; height: 36px; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
  color: var(--tile-color); --mdc-icon-size: 22px;
}
.tile-icon::before {
  content: ""; position: absolute; inset: 0;
  background: var(--tile-color); opacity: 0.2;
  transition: opacity 180ms ease-in-out;
}
.head:hover .tile-icon::before { opacity: 0.35; }
.tile-icon > * { position: relative; }
.tile-info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
.primary, .secondary { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.primary {
  font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
  line-height: 20px; letter-spacing: 0.1px; color: var(--primary-text-color);
}
.secondary {
  font-size: var(--ha-font-size-s, 12px); line-height: 16px;
  letter-spacing: 0.4px; color: var(--secondary-text-color);
}
.live-dot {
  flex: none; width: 8px; height: 8px; border-radius: var(--ha-border-radius-circle, 50%);
  background: var(--tile-color); opacity: 0;
}
.ringing .live-dot { opacity: 1; animation: bt-pulse 1.4s ease-in-out infinite; }
.talking .live-dot { opacity: 1; }

/* --- body: drawing + content ------------------------------------------- */
.body { display: flex; flex-direction: column; gap: var(--ha-space-3, 12px); }
.content { min-width: 0; display: flex; flex-direction: column; gap: var(--ha-space-3, 12px); }
.device-wrap {
  align-self: center; width: var(--bt-device-width, 140px); max-width: 100%;
  display: flex; flex-direction: column; gap: 6px; align-items: center;
}
.device-wrap[hidden] { display: none; }

/* --- the drawing -------------------------------------------------------- */
.device { position: relative; width: 100%; aspect-ratio: 1 / 1; }
.device svg { display: block; width: 100%; height: 100%; overflow: visible; }
.bt-body {
  fill: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  stroke: var(--divider-color, rgba(0, 0, 0, 0.12));
  stroke-width: 1;
}
.bt-halo { fill: none; stroke: var(--tile-color); stroke-width: 2; opacity: 0; }
.ringing .bt-halo { opacity: 1; animation: bt-halo 1.4s ease-in-out infinite; }
.talking .bt-halo { opacity: 0.55; }
.bt-bezel {
  fill: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
  stroke: var(--divider-color, rgba(0, 0, 0, 0.12));
  stroke-width: 1;
}
.bt-cam { fill: color-mix(in srgb, var(--primary-text-color) 22%, transparent); }
.bt-screen-base { fill: var(--bt-screen); }
.bt-glyph { fill: var(--secondary-text-color); }
.bt-dot { fill: color-mix(in srgb, var(--primary-text-color) 32%, transparent); }
.bt-split { stroke: var(--divider-color, rgba(0, 0, 0, 0.12)); stroke-width: 1; }
/* the b and the o carry their counter as a second subpath, so evenodd is
   what makes them holes instead of solid shapes */
.bt-brand path { fill: var(--secondary-text-color); fill-rule: evenodd; }
.bt-hit { fill: transparent; }
.bt-key { outline: none; }
.bt-key.on .bt-glyph { fill: var(--tile-color); }
.ringing .bt-answer .bt-glyph { fill: var(--success-color, #43a047); animation: bt-pulse 1.4s ease-in-out infinite; }
.ringing .bt-hangup .bt-glyph { fill: var(--error-color, #db4437); }
.ringing .bt-bell .bt-glyph { fill: var(--tile-color); animation: bt-pulse 1.4s ease-in-out infinite; }
.offline .bt-glyph { fill: var(--disabled-text-color, #bdbdbd); }

/* the live stream takes the drawing's place while a call is up */
.stream {
  position: relative; align-self: center; width: 100%; max-width: 480px;
  border-radius: var(--ha-border-radius-lg, 12px); overflow: hidden;
  background: var(--bt-screen);
  /* the card Home Assistant builds for us must not draw a surface of its own */
  --ha-card-border-width: 0;
  --ha-card-border-radius: 0;
  --ha-card-box-shadow: none;
  --ha-card-background: transparent;
}
.stream[hidden] { display: none; }
.preview {
  position: relative; align-self: center; width: 100%; max-width: 480px;
  padding: 0; overflow: hidden; cursor: pointer; outline: none;
  border-radius: var(--ha-border-radius-lg, 12px); background: var(--bt-screen);
}
.preview[hidden] { display: none; }
.preview:focus-visible { box-shadow: 0 0 0 2px var(--tile-color); }
.preview-img { display: block; width: 100%; height: auto; }
.stream-video {
  display: block; width: 100%; background: var(--bt-screen); object-fit: contain;
  /* 16:9 only until the device says what it actually sends, then no bands */
  aspect-ratio: var(--bt-video-aspect, 16 / 9);
  transition: aspect-ratio var(--ha-animation-duration-normal, 200ms) ease;
}
.stream-video[hidden] { display: none; }
.stream-controls {
  position: absolute; inset-inline-end: 6px; bottom: 6px; z-index: 2;
  display: flex; gap: 2px;
}
.stream-controls .icon-button { width: 40px; height: 40px; color: var(--text-primary-color, #fff); }
.stream-controls .icon-button.on { color: var(--tile-color); }
.stream-overlay {
  position: absolute; inset: 0; z-index: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  padding: var(--ha-space-4, 16px); text-align: center;
  color: var(--text-primary-color, #fff); --mdc-icon-size: 32px;
  font-size: var(--ha-font-size-s, 12px);
}
.stream-overlay[hidden] { display: none; }
.stream-overlay ha-icon { color: var(--tile-color); }
.stream-overlay.pulsing ha-icon { animation: bt-spin 1.1s linear infinite; }
.stream-label {
  position: absolute; inset-inline-start: 10px; bottom: 10px; z-index: 1;
  display: flex; align-items: center; gap: 6px; padding: 4px 10px;
  border-radius: var(--ha-border-radius-pill, 9999px);
  background: rgba(0, 0, 0, 0.55); color: var(--text-primary-color, #fff);
  font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
  --mdc-icon-size: 16px;
}
.stream-unlock {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3;
  display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border: 0;
  border-radius: var(--ha-border-radius-pill, 9999px); cursor: pointer;
  background: rgba(0, 0, 0, 0.78); color: var(--text-primary-color, #fff);
  font: inherit; font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
  --mdc-icon-size: 20px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
}
.stream-unlock[hidden] { display: none; }
/* a Call Home session carries no picture, so the panel stands on its own */
.stream.audio {
  min-height: 132px;
  background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
}
.stream.audio .stream-video { display: none; }
.stream.audio .stream-overlay { position: static; color: var(--primary-text-color); }
.stream.audio .stream-controls .icon-button { color: var(--secondary-text-color); }
.stream.audio .stream-controls .icon-button.on { color: var(--tile-color); }
.stream.audio .stream-label { display: none; }

.device-caption {
  font-size: var(--ha-font-size-xs, 10px); line-height: 1.2; letter-spacing: 0.4px;
  color: var(--secondary-text-color); text-align: center;
}

/* --- the display -------------------------------------------------------- */
.screen {
  position: absolute; left: 17%; top: 13.5%; width: 66.5%; height: 39.5%;
  border-radius: 2px; overflow: hidden; background: var(--bt-screen);
  display: flex; align-items: center; justify-content: center;
  color: var(--text-primary-color, #fff); cursor: pointer; outline: none;
  padding: 0; border: none;
}
.screen:focus-visible { box-shadow: 0 0 0 2px var(--tile-color); }
.screen img { width: 100%; height: 100%; object-fit: cover; display: block; }
.screen .placeholder {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  color: color-mix(in srgb, var(--text-primary-color, #fff) 55%, transparent);
  --mdc-icon-size: 22%;
}
.screen .placeholder span {
  font-size: 9px; letter-spacing: 0.4px; text-transform: uppercase;
}
.screen .stamp {
  position: absolute; left: 0; right: 0; bottom: 0;
  padding: 3px 4px;
  font-size: 8px; line-height: 1.1; letter-spacing: 0.2px;
  color: var(--text-primary-color, #fff);
  background: linear-gradient(to top, rgba(0, 0, 0, 0.62), transparent);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  text-align: start;
}

/* --- alert -------------------------------------------------------------- */
.alert {
  position: relative; display: flex; align-items: center; padding: 10px 12px;
  border-radius: var(--ha-border-radius-lg, 12px); overflow: hidden;
}
.alert::before { content: ""; position: absolute; inset: 0; background: var(--tile-color); opacity: 0.12; }
.alert ha-icon { position: relative; flex: none; color: var(--tile-color); --mdc-icon-size: 20px; }
.alert .text {
  position: relative; margin-inline-start: 8px; min-width: 0;
  font-size: var(--ha-font-size-m, 14px); line-height: normal; color: var(--primary-text-color);
}
.alert .text b { font-weight: var(--ha-font-weight-bold, 700); }

/* --- badges ------------------------------------------------------------- */
.tabs {
  position: relative; display: flex; gap: 4px; padding: 4px; height: 40px; box-sizing: border-box;
  border-radius: var(--ha-border-radius-lg, 12px);
}
.tabs[hidden] { display: none; }
.tabs::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit;
  background: var(--disabled-color, #bdbdbd); opacity: 0.2;
}
.tab {
  position: relative; flex: 1; min-width: 0; border-radius: calc(var(--ha-border-radius-lg, 12px) - 4px);
  font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
  color: var(--primary-text-color); outline: none;
}
.tab::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit;
  background: var(--tile-color); opacity: 0; transition: opacity 80ms ease-in-out;
}
.tab:hover::before { opacity: 0.2; }
.tab.selected { color: var(--text-primary-color, #fff); }
.tab.selected::before { opacity: 1; }
.tab:focus-visible { box-shadow: 0 0 0 2px var(--tile-color); }
.tab span { position: relative; display: block; padding: 0 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tab .dot {
  position: absolute; top: 4px; inset-inline-end: 6px; width: 6px; height: 6px;
  border-radius: var(--ha-border-radius-circle, 50%); background: var(--tile-color);
}
.tab.selected .dot { background: var(--text-primary-color, #fff); }

.badges { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.badge {
  /* 36px, the height core gives ha-badge, instead of the 32 this had */
  display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px;
  box-sizing: border-box; min-width: 0;
  border-radius: var(--ha-badge-border-radius, 16px);
  border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0));
}
.badge ha-icon { --mdc-icon-size: 16px; margin-inline-start: -2px; color: var(--badge-color, var(--secondary-text-color)); }
.badge .label { font-size: var(--ha-font-size-xs, 10px); font-weight: 500; line-height: 11px; letter-spacing: 0.1px; color: var(--secondary-text-color); }
.badge .value { font-size: var(--ha-font-size-s, 12px); font-weight: 500; line-height: 1.2; letter-spacing: 0.1px; color: var(--primary-text-color); white-space: nowrap; }
.badge .stack { display: flex; flex-direction: column; min-width: 0; }

/* --- buttons ------------------------------------------------------------ */
.features { display: flex; flex-wrap: wrap; gap: 8px; }
.button {
  position: relative; overflow: hidden; z-index: 0;
  flex: 1 1 var(--button-basis, min(70px, 45%)); min-width: 0; min-height: 42px;
  display: flex; flex-direction: var(--button-flow, column); align-items: center;
  justify-content: var(--button-pack, flex-start); gap: 4px 8px; padding: 8px 4px;
  border-radius: var(--radius);
  font-size: var(--button-font, var(--ha-font-size-s, 12px)); font-weight: var(--ha-font-weight-medium, 500);
  color: var(--primary-text-color); --mdc-icon-size: 20px; outline: none;
}
.button::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: var(--disabled-color, #bdbdbd); opacity: 0.2;
  transition: opacity 180ms ease-in-out;
}
.button:hover:not(:disabled)::before { opacity: 0.3; }
.button.tonal::before { background: var(--tile-color); }
.button.primary::before { background: var(--tile-color); opacity: 1; }
.button.primary { color: var(--text-primary-color, #fff); }
/* white text on the raw token sits near 3:1; a slightly deeper fill clears
   what the label needs at this size, and stays obviously red or green */
.button.danger::before { background: color-mix(in srgb, var(--error-color, #db4437) 80%, #000); opacity: 1; }
.button.danger { color: var(--text-primary-color, #fff); }
.button.success::before { background: color-mix(in srgb, var(--success-color, #43a047) 80%, #000); opacity: 1; }
.button.success { color: var(--text-primary-color, #fff); }
.button.success.flash { animation: bt-flash var(--ha-animation-duration-slow, 350ms) ease-out 2; }
/* while it rings, the answer button asks to be pressed */
.button.calling { animation: bt-breathe 2s ease-in-out infinite; }
.button.calling ha-icon { animation: bt-ring 2s ease-in-out infinite; }
.button:focus-visible { box-shadow: 0 0 0 2px var(--tile-color); }
.button:disabled { color: var(--disabled-text-color, #bdbdbd); }
.button > * { position: relative; }
/* A button always shows its name, on two lines at most: two doors with the same
   icon are told apart by nothing else. */
.button .text {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  min-width: 0; max-width: 100%; overflow: hidden; line-height: calc(4 / 3);
  overflow-wrap: anywhere; text-wrap: balance;
}
/* The name sits under the icon, and beside it once every button has 120px.
   The queries see the container's content box, so these are row widths. */
.features[data-count="1"] { ${NAME_BESIDE} }
@container (min-width: 248px) { .features[data-count="2"] { ${NAME_BESIDE} } }
@container (min-width: 376px) { .features[data-count="3"] { ${NAME_BESIDE} } }
@container (min-width: 504px) { .features[data-count="4"] { ${NAME_BESIDE} } }
@container (min-width: 632px) { .features[data-count="5"] { ${NAME_BESIDE} } }
@container (min-width: 760px) { .features[data-count="6"] { ${NAME_BESIDE} } }
/* Under 70px a button breaks words, so the row wraps before that, and evenly:
   2+2, 3+2 and 3+3 rather than a last button on its own line. */
@container (width < 304px) { .features[data-count="4"] { --button-basis: 40%; } }
@container (width < 382px) { .features[data-count="5"] { --button-basis: max(30%, min(70px, 45%)); } }
@container (width < 460px) { .features[data-count="6"] { --button-basis: max(30%, min(70px, 45%)); } }
/* half a phone wide, two do not fit side by side: one per row, name beside the icon */
@container (width < 148px) { .features:not([data-count="2"]) { --button-basis: 100%; ${NAME_BESIDE} } }

/* --- recent calls ------------------------------------------------------- */
/* The recent calls live behind a row that expands the card, like a feature row. */
.expander {
  position: relative; overflow: hidden; z-index: 0;
  display: flex; align-items: center; gap: 8px;
  width: 100%; height: 42px; padding: 0 12px; box-sizing: border-box;
  border-radius: var(--radius); outline: none;
  font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
  color: var(--primary-text-color); --mdc-icon-size: 20px;
}
.expander::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: var(--disabled-color, #bdbdbd); opacity: 0.2;
  transition: opacity 180ms ease-in-out;
}
.expander:hover::before { opacity: 0.3; }
.expander:focus-visible { box-shadow: 0 0 0 2px var(--tile-color); }
.expander > * { position: relative; }
.expander .label {
  flex: 1; min-width: 0; text-align: start;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.expander .chev { display: block; transition: transform var(--ha-animation-duration-fast, 150ms) ease-in-out; }
.expander[aria-expanded="true"] .chev { transform: rotate(180deg); }

.history { display: flex; flex-direction: column; gap: 8px; }
.history[hidden] { display: none; }
.empty { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); }

/* one row per call: snapshot, outcome, when */
.calls { display: flex; flex-direction: column; gap: 2px; }
/* a text button, like the ones core uses to reveal more of a list */
.show-all {
  position: relative; overflow: hidden;
  display: flex; align-items: center; justify-content: center; gap: 6px;
  width: 100%; height: 36px; padding: 0 12px; box-sizing: border-box;
  border-radius: var(--radius); outline: none;
  font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
  color: var(--primary-color); --mdc-icon-size: 18px;
}
.show-all::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: var(--primary-color); opacity: 0;
  transition: opacity 120ms ease-in-out;
}
.show-all:hover::before { opacity: 0.08; }
.show-all:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
.show-all > * { position: relative; }
.call {
  position: relative; overflow: hidden; display: flex; align-items: center; gap: 10px;
  width: 100%; padding: 4px; box-sizing: border-box; text-align: start; outline: none;
  border-radius: var(--ha-border-radius-md, 8px);
}
.call::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: var(--disabled-color, #bdbdbd); opacity: 0;
  transition: opacity 120ms ease-in-out;
}
.call:hover::before { opacity: 0.16; }
.call:focus-visible { box-shadow: inset 0 0 0 2px var(--tile-color); }
.call > * { position: relative; }
.call .thumb, .call .no-thumb {
  flex: none; width: 56px; aspect-ratio: 4 / 3;
  border-radius: var(--ha-border-radius-sm, 4px); overflow: hidden;
}
.call .thumb { object-fit: cover; display: block; background: var(--bt-screen); }
.call .no-thumb {
  display: flex; align-items: center; justify-content: center;
  background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
  color: var(--secondary-text-color); --mdc-icon-size: 20px;
}
.call .info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.call .outcome {
  display: flex; align-items: center; gap: 6px; --mdc-icon-size: 16px;
  font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
  line-height: 18px; color: var(--primary-text-color);
}
.call .outcome ha-icon { flex: none; color: var(--call-color, var(--secondary-text-color)); }
.call .where, .call .when {
  font-size: var(--ha-font-size-s, 12px); line-height: 16px; color: var(--secondary-text-color);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.call .when { flex: none; text-align: end; font-variant-numeric: tabular-nums; }

/* --- snapshot dialog ---------------------------------------------------- */
dialog {
  width: min(580px, 95vw); max-height: min(80vh, 720px); padding: 0; border: none; overflow: hidden;
  border-radius: var(--ha-dialog-border-radius, var(--ha-border-radius-3xl, 24px));
  background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
  color: var(--primary-text-color);
  box-shadow: var(--ha-box-shadow-l, 0 16px 32px -6px rgba(0, 0, 0, 0.2));
  font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif);
  flex-direction: column;
  /* core opens and closes its dialogs in about 200ms; browsers without
     allow-discrete simply show them at once */
  opacity: 0;
  transform: translateY(10px) scale(0.97);
  transition:
    opacity var(--ha-animation-duration-normal, 200ms) ease,
    transform var(--ha-animation-duration-normal, 200ms) ease,
    overlay var(--ha-animation-duration-normal, 200ms) allow-discrete,
    display var(--ha-animation-duration-normal, 200ms) allow-discrete;
}
/* display only on [open], or the dialog would lose the UA's own display:none */
dialog[open] { opacity: 1; transform: none; display: flex; }
@starting-style {
  dialog[open] { opacity: 0; transform: translateY(10px) scale(0.97); }
}
dialog::backdrop {
  background: rgba(0, 0, 0, 0.32);
  opacity: 0;
  transition:
    opacity var(--ha-animation-duration-normal, 200ms) ease,
    overlay var(--ha-animation-duration-normal, 200ms) allow-discrete,
    display var(--ha-animation-duration-normal, 200ms) allow-discrete;
}
dialog[open]::backdrop { opacity: 1; }
@starting-style {
  dialog[open]::backdrop { opacity: 0; }
}
.dialog-header { flex: none; display: flex; align-items: center; gap: 8px; padding: 12px 12px 8px 24px; }
.dialog-title {
  flex: 1; min-width: 0;
  font-size: var(--ha-font-size-2xl, 24px); line-height: 1.2;
  font-weight: var(--ha-font-weight-normal, 400);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.icon-button {
  position: relative; overflow: hidden; flex: none;
  width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;
  border-radius: var(--ha-border-radius-circle, 50%);
  color: var(--secondary-text-color); --mdc-icon-size: 24px; outline: none;
}
.icon-button::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: currentColor; opacity: 0; transition: opacity 120ms ease-in-out;
}
.icon-button:hover::before { opacity: 0.08; }
.icon-button:focus-visible { box-shadow: 0 0 0 2px var(--tile-color); }
.icon-button > * { position: relative; }
.dialog-content {
  flex: 1 1 auto; min-height: 0; padding: 0 24px 24px;
  /* scrolls on its own, and the page behind it stays where it is */
  overflow-y: auto; overscroll-behavior: contain;
}
.dialog-content img { width: 100%; height: auto; display: block; border-radius: var(--ha-border-radius-lg, 12px); }
@media (max-width: 870px), (max-height: 500px) {
  /* a bottom sheet, so it slides up instead of scaling in */
  dialog {
    width: 100vw; max-width: 100vw; margin: auto 0 0; max-height: 90vh;
    border-radius: var(--ha-border-radius-2xl, 20px) var(--ha-border-radius-2xl, 20px) 0 0;
    padding-bottom: var(--safe-area-inset-bottom, 0px);
    transform: translateY(24px);
  }
  @starting-style {
    dialog[open] { transform: translateY(24px); }
  }
}

/* --- device layout ------------------------------------------------------ */
[data-layout="device"] .device-caption { display: none; }
[data-layout="compact"] .device-wrap { display: none; }

/* --- kiosk: a wall tablet or a View Assist screen ----------------------
   Nothing else shares that screen, so the picture takes all of it and the
   controls float over it the way a phone call does: the entrance and what
   it is doing at the top, round buttons along the bottom. One tab per
   entrance, and the one that rings selects itself. */
[data-layout="kiosk"] {
  position: relative; height: 100%; padding: 0; gap: 0; overflow: hidden;
  /* a view that hands out no height of its own would leave nothing to see,
     since everything on this layout is positioned over the picture */
  /* the same as the four rows getGridOptions allows as a minimum, 4 x 56 + 3 x 8 */
  min-height: 248px;
  background: var(--bt-screen);
  /* the height is definite here, so the card can be asked about its shape
     and not only its width, which inline-size alone cannot answer */
  container-type: size;
}
[data-layout="kiosk"] .device-wrap,
[data-layout="kiosk"] .badges,
[data-layout="kiosk"] .expander,
[data-layout="kiosk"] .history,
[data-layout="kiosk"] .stream-label,
[data-layout="kiosk"] .live-dot,
[data-layout="kiosk"] .tile-icon { display: none; }

/* the picture is the screen */
[data-layout="kiosk"] .body { position: absolute; inset: 0; display: block; }
[data-layout="kiosk"] .preview,
[data-layout="kiosk"] .stream {
  position: absolute; inset: 0; width: 100%; max-width: none; border-radius: 0;
  /* the centring these carry elsewhere would shrink them to their content
     here, where the content is the one thing that has to fill the screen */
  align-self: stretch;
}
[data-layout="kiosk"] .preview-img,
[data-layout="kiosk"] .stream-video {
  width: 100%; height: 100%; aspect-ratio: auto; object-fit: cover;
}
[data-layout="kiosk"] .stream.audio { min-height: 0; border: none; background: var(--bt-screen); }
[data-layout="kiosk"] .stream.audio .stream-overlay {
  position: absolute; color: var(--text-primary-color, #fff); --mdc-icon-size: 48px;
}

/* who is at the door, over a scrim that keeps it legible on any picture */
[data-layout="kiosk"] .head {
  position: absolute; inset-inline: 0; top: 0; z-index: 3; border-radius: 0;
  flex-direction: column; align-items: center; gap: 2px; text-align: center;
  padding: var(--ha-space-5, 20px) var(--ha-space-4, 16px) var(--ha-space-10, 40px);
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.65), rgba(0, 0, 0, 0));
}
[data-layout="kiosk"]:has(.tabs:not([hidden])) .head { padding-top: 60px; }
/* the scrim reaches down over the picture, so it must not take taps with it */
[data-layout="kiosk"] .head { pointer-events: none; }
[data-layout="kiosk"] .tile-info { flex: none; align-items: center; max-width: 100%; }
/* centred text is as wide as its words and runs off both sides, so the
   ellipsis these carry needs a width to stop at */
[data-layout="kiosk"] .primary, [data-layout="kiosk"] .secondary { max-width: 100%; }
[data-layout="kiosk"] .primary {
  font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-normal, 400);
  color: rgba(255, 255, 255, 0.75);
}
[data-layout="kiosk"] .secondary {
  font-size: var(--ha-font-size-2xl, 24px); line-height: 30px; letter-spacing: 0;
  font-weight: var(--ha-font-weight-medium, 500); color: var(--text-primary-color, #fff);
}

/* the tabs float rather than take a row of their own */
[data-layout="kiosk"] .tabs {
  position: absolute; z-index: 4; top: var(--ha-space-3, 12px); left: 50%;
  transform: translateX(-50%); width: auto; max-width: calc(100% - 24px); height: 36px;
  backdrop-filter: blur(8px);
}
[data-layout="kiosk"] .tabs::before { background: rgba(0, 0, 0, 0.45); opacity: 1; }
/* they shrink when a name is long, but never so much that one can't be tapped */
[data-layout="kiosk"] .tab { flex: 0 1 auto; min-width: 72px; color: rgba(255, 255, 255, 0.8); }
/* more entrances than that minimum has room for on a phone: all of them give way */
[data-layout="kiosk"] .tabs:has(.tab:nth-child(4)) .tab { min-width: 0; }
[data-layout="kiosk"] .tab.selected { color: var(--text-primary-color, #fff); }
[data-layout="kiosk"] .tab span { padding: 0 12px; }

/* the actions sit on the picture, not under it */
[data-layout="kiosk"] .content {
  position: absolute; inset-inline: 0; bottom: 0; z-index: 3;
  padding: var(--ha-space-10, 40px) var(--ha-space-4, 16px) var(--ha-space-5, 20px);
  background: linear-gradient(to top, rgba(0, 0, 0, 0.7), rgba(0, 0, 0, 0));
}
[data-layout="kiosk"] .features {
  justify-content: center; align-items: flex-end; flex-wrap: wrap;
  gap: var(--ha-space-5, 20px);
}
[data-layout="kiosk"] .button {
  flex: 0 0 auto; width: 84px; height: auto; padding: 0; gap: 6px; border-radius: 0;
  flex-direction: column; color: var(--text-primary-color, #fff);
  font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
}
/* the background follows the icon alone, so the label can sit under the circle */
[data-layout="kiosk"] .button::before {
  inset: auto; top: 0; left: 50%; transform: translateX(-50%);
  width: 56px; height: 56px; border-radius: var(--ha-border-radius-circle, 50%);
  background: rgba(255, 255, 255, 0.18); opacity: 1; backdrop-filter: blur(8px);
}
[data-layout="kiosk"] .button:hover:not(:disabled)::before { background: rgba(255, 255, 255, 0.32); opacity: 1; }
[data-layout="kiosk"] .button.tonal::before { background: rgba(255, 255, 255, 0.28); }
[data-layout="kiosk"] .button.primary::before { background: var(--tile-color); }
[data-layout="kiosk"] .button.success::before { background: var(--success-color, #43a047); }
[data-layout="kiosk"] .button.danger::before { background: var(--error-color, #db4437); }
[data-layout="kiosk"] .button:disabled { color: rgba(255, 255, 255, 0.5); }
[data-layout="kiosk"] .button:disabled::before { background: rgba(255, 255, 255, 0.1); }
[data-layout="kiosk"] .button ha-icon {
  display: flex; align-items: center; justify-content: center; height: 56px; --mdc-icon-size: 26px;
}
[data-layout="kiosk"] .button .text { display: block; white-space: nowrap; text-overflow: ellipsis; line-height: normal; }
/* answering and hanging up are told apart by colour, so the row stays even */

/* the call's own controls are in the row below, so the corner stays clear;
   without the row they stay on the picture, out of the way of the header */
[data-layout="kiosk"].controls .stream-controls { display: none; }
[data-layout="kiosk"]:not(.controls) .stream-controls {
  z-index: 4; bottom: auto; top: var(--ha-space-3, 12px); inset-inline-end: var(--ha-space-3, 12px);
}
[data-layout="kiosk"]:not(.controls) .stream-controls .icon-button { width: 48px; height: 48px; --mdc-icon-size: 24px; }
[data-layout="kiosk"]:not(.controls) .stream-controls .icon-button::before { background: rgba(0, 0, 0, 0.45); opacity: 1; }
/* a muted microphone or speaker turns solid, the way a phone shows mute */
[data-layout="kiosk"] .button.muted::before { background: var(--text-primary-color, #fff); }
[data-layout="kiosk"] .button.muted ha-icon { color: var(--bt-screen); }

/* a ring around the whole screen, seen from across the room */
[data-layout="kiosk"].ringing::after {
  content: ""; position: absolute; inset: 0; z-index: 5; pointer-events: none;
  border: 3px solid var(--tile-color); animation: bt-glow 1.8s ease-in-out infinite;
}
@keyframes bt-glow {
  0%, 100% { box-shadow: inset 0 0 0 0 color-mix(in srgb, var(--tile-color) 40%, transparent); }
  50% { box-shadow: inset 0 0 30px 6px color-mix(in srgb, var(--tile-color) 40%, transparent); }
}
/* a narrow screen has less room between the buttons */
@container (max-width: 420px) {
  [data-layout="kiosk"] .features { gap: var(--ha-space-2, 8px); }
  [data-layout="kiosk"] .button { width: 72px; }
  [data-layout="kiosk"] .secondary { font-size: var(--ha-font-size-xl, 20px); line-height: 26px; }
}
/* upright there is little width and plenty of height: a long name takes two lines */
@container (orientation: portrait) {
  [data-layout="kiosk"] .secondary {
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
    white-space: normal; text-wrap: balance;
  }
}
[data-layout="device"] .bt-key[role="button"] { cursor: pointer; }
[data-layout="device"] .bt-key[role="button"]:hover .bt-glyph { fill: var(--tile-color); }
[data-layout="device"] .bt-key[role="button"]:focus-visible .bt-hit {
  fill: color-mix(in srgb, var(--tile-color) 20%, transparent);
  stroke: var(--tile-color); stroke-width: 1.5;
}
[data-layout="device"] .bt-key.off { opacity: 0.35; pointer-events: none; }

/* --- narrow containers --------------------------------------------------- */
@container (max-width: 300px) {
  .device-wrap { width: min(var(--bt-device-width, 140px), 112px); }
}

/* --- motion -------------------------------------------------------------- */
@keyframes bt-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
@keyframes bt-breathe {
  0%, 22%, 100% { transform: none; }
  11% { transform: scale(1.035); }
}
@keyframes bt-ring {
  0%, 26%, 100% { transform: rotate(0deg); }
  4% { transform: rotate(-14deg); }
  9% { transform: rotate(12deg); }
  14% { transform: rotate(-10deg); }
  19% { transform: rotate(8deg); }
}
@keyframes bt-spin {
  to { transform: rotate(360deg); }
}
@keyframes bt-flash {
  0%, 100% { transform: none; }
  50% { transform: scale(1.03); }
}
@keyframes bt-halo {
  0%, 100% { opacity: 0.9; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  * { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}
`;

/* --------------------------------------------------------------- the card */

/** How long Call Home stays off once a ring or a call is over. */
const CALL_HOME_HOLD = 3000;

/** How long a door opened without its lock shows as open: what a lock takes. */
const DOOR_OPENED_HOLD = 5000;

/** Default width of the drawing, per layout. */
const DEVICE_WIDTH = { panel: 140, device: 260 };

/**
 * A notification can link to a dashboard with ?answer=<camera entity>, the way
 * the actionable doorbell notification does, and the card picks the call up by
 * itself. Guarded per handled URL so only the first matching card on the page
 * acts on it and a failed replaceState cannot loop on later renders, while a
 * subsequent notification in the same session still answers cleanly.
 */
const AUTO_ANSWER_PARAM = 'answer';
let lastAutoAnswerUrl = null;

/**
 * What a free action calls when the config does not name a service. Anything
 * not listed falls back to homeassistant.toggle, which exists for every
 * domain that can be toggled at all.
 */
const ACTION_SERVICES = {
  light: 'light.toggle',
  switch: 'switch.toggle',
  fan: 'fan.toggle',
  input_boolean: 'input_boolean.toggle',
  cover: 'cover.toggle',
  button: 'button.press',
  input_button: 'input_button.press',
  scene: 'scene.turn_on',
  script: 'script.turn_on',
  automation: 'automation.trigger',
};
const ACTIVE_STATES = new Set(['on', 'open', 'opening', 'unlocked']);

/** A door the integration reports as released, whatever word it uses for it. */
const LOCK_OPEN_STATES = ['unlocked', 'open', 'opening'];

/** How many past calls the expanded list asks for, and how many it shows inline. */
const HISTORY_LIMIT = 50;
const HISTORY_PREVIEW = 5;

const DEFAULTS = {
  // the drawing is a Classe 100X, and the device registry reports the bridge
  // (BNC1) for the 100X and the 300X alike, so it cannot be chosen for the
  // user: whoever wants it picks panel or device
  layout: 'compact',
  color: 'blue',
  auto_answer: true,
  hang_up_in_background: true,
  show_tabs: true,
  show_badges: true,
  show_controls: true,
  show_history: true,
};

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== undefined && value !== null) node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) if (child) node.appendChild(child);
  return node;
}

const icon = (name) => el('ha-icon', { icon: name });

/** The round close button Home Assistant puts in a dialog header. */
const closeButton = (label, onClose) =>
  el('button', { class: 'icon-button', type: 'button', 'aria-label': label, title: label, onclick: onClose }, [
    icon('mdi:close'),
  ]);

class Bticino100xCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement(EDITOR_TYPE);
  }

  static getStubConfig(hass) {
    const entry = Object.values(hass?.entities || {}).find((e) => e.platform === DOMAIN && e.device_id);
    return { device_id: entry ? entry.device_id : '' };
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._history = null;
    this._historyKey = null;
    this._historyBusy = false;
    this._expanded = false;
    this._stream = null;
    this._session = null;
    this._answeredRing = null;
    this._soundOn = true;
    this._selectedUnit = null;
  }

  setConfig(config) {
    if (!config) throw new Error('Invalid configuration');
    this._config = { ...DEFAULTS, ...config };
    // show_device: false was how the drawing used to be turned off
    if (this._config.show_device === false) this._config.layout = 'compact';
    delete this._config.show_device;
    if (!['panel', 'device', 'compact', 'kiosk'].includes(this._config.layout)) this._config.layout = 'compact';
    this.style.setProperty('--bt-accent', colorVar(this._config.color || 'blue'));
    // the layout has to be readable from outside the shadow root as well
    this.dataset.layout = this._config.layout;
    this._root = null; // the layout drives the skeleton, so rebuild it
    this.shadowRoot.innerHTML = '';
    if (this._hass) this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._shouldUpdate(old, hass)) this._render();
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    this._detached = false;
    if (this._hass) this._render();
    // Relative times go stale between state updates, so refresh them on a tick.
    this._tick =
      this._tick ||
      setInterval(() => {
        if (this._root) this._sync();
      }, 60000);
  }

  disconnectedCallback() {
    this._detached = true;
    if (this._tick) {
      clearInterval(this._tick);
      this._tick = null;
    }
    clearTimeout(this._entranceOpenedTimer);
    this._entranceOpenedTimer = null;
    this._entranceOpened = null;
    // a WebRTC session must not outlive the card on screen
    this._stopSession();
    this._stream = null;
  }

  getCardSize() {
    const sizes = { device: 6, panel: 4, compact: 3, kiosk: 8 };
    const base = sizes[this._config?.layout] ?? 4;
    return this._expanded ? base + 2 : base;
  }

  getGridOptions() {
    // a call screen is worth the whole width and a definite height; the other
    // layouts take the height of what is in them, as every other card does
    if (this._config?.layout === 'kiosk') return { columns: 'full', rows: 6, min_rows: 4, min_columns: 6 };
    return { columns: 12, min_columns: 6 };
  }

  _shouldUpdate(old, hass) {
    if (old.entities !== hass.entities || old.locale !== hass.locale) return true;
    if (old.language !== hass.language || old.themes !== hass.themes) return true;
    const watched = this._watched || [];
    return watched.some((id) => old.states[id] !== hass.states[id]);
  }

  /* ----------------------------------------------------------- rendering */

  _render() {
    const hass = this._hass;
    if (!hass || !this._config) return;

    const found = applyOverrides(hass, resolveEntities(hass, this._config.device_id), this._config);
    this._found = found;
    this._watched = found.all.slice();

    if (!this._config.device_id && !found.all.length) {
      this._renderNotice(t(hass, 'no_device'));
      return;
    }
    if (!found.all.length) {
      this._renderNotice(t(hass, 'no_entities'));
      return;
    }

    if (!this._root) this._build();
    this._sync();
    this._maybeAutoAnswer();
  }

  _renderNotice(message) {
    this.shadowRoot.innerHTML = '';
    this._root = null;
    const style = el('style', { text: STYLE });
    const alert = el('div', { class: 'alert' }, [
      icon('mdi:information-outline'),
      el('div', { class: 'text', text: message }),
    ]);
    const card = el('ha-card', {}, [el('div', { class: 'card' }, [alert])]);
    this.shadowRoot.append(style, card);
  }

  _build() {
    const hass = this._hass;
    const interactive = this._config.layout === 'device';
    this.shadowRoot.innerHTML = '';

    // the caches below point at nodes that are about to be thrown away: keeping
    // them would leave the rebuilt card without its badges and buttons
    this._badgeSignature = null;
    this._buttonSignature = null;
    this._listSignature = null;
    this._tabSignature = null;
    this._badgeNodes = {};
    this._buttonNodes = {};
    this._tabNodes = new Map();

    const nodes = {};
    nodes.icon = icon('mdi:doorbell-video');
    nodes.primary = el('div', { class: 'primary' });
    nodes.secondary = el('div', { class: 'secondary' });
    nodes.dot = el('div', { class: 'live-dot' });
    nodes.head = el(
      'div',
      {
        class: 'head',
        role: 'button',
        tabindex: '0',
        onclick: () => this._openMoreInfo(this._primaryEntity()),
        onkeydown: (ev) => this._activate(ev, () => this._openMoreInfo(this._primaryEntity())),
      },
      [
        el('div', { class: 'tile-icon' }, [nodes.icon]),
        el('div', { class: 'tile-info' }, [nodes.primary, nodes.secondary]),
        nodes.dot,
      ],
    );

    nodes.screenImg = el('img', { alt: '', decoding: 'async', loading: 'lazy' });
    nodes.screenImg.style.display = 'none';
    nodes.standbyText = el('span', { text: t(hass, 'standby') });
    nodes.screenPlaceholder = el('div', { class: 'placeholder' }, [icon('mdi:cctv'), nodes.standbyText]);
    nodes.screenStamp = el('div', { class: 'stamp' });
    nodes.screen = el(
      'button',
      {
        class: 'screen',
        type: 'button',
        onclick: (ev) => {
          ev.stopPropagation();
          this._openMoreInfo(this._activeCamera(this._status()) || this._found.snapshot);
        },
      },
      [nodes.screenImg, nodes.screenPlaceholder, nodes.screenStamp],
    );

    nodes.device = el('div', { class: 'device', html: deviceSvg(interactive) });
    nodes.device.appendChild(nodes.screen);
    nodes.deviceWrap = el('div', { class: 'device-wrap' }, [
      nodes.device,
      el('div', { class: 'device-caption', text: 'Classe 100X' }),
    ]);

    if (interactive) this._wireKeys(nodes.device);

    nodes.badges = el('div', { class: 'badges' });
    nodes.features = el('div', { class: 'features' });
    nodes.tabs = el('div', { class: 'tabs', role: 'tablist' });
    nodes.tabs.hidden = true;
    nodes.content = el('div', { class: 'content' }, [nodes.badges, nodes.features]);

    nodes.video = el('video', { class: 'stream-video', autoplay: '', playsinline: '' });
    nodes.video.muted = true;
    nodes.audio = el('audio', { autoplay: '' });
    // a track can change size mid-call, so listen to both events
    nodes.video.addEventListener('loadedmetadata', () => this._applyVideoAspect());
    nodes.video.addEventListener('resize', () => this._applyVideoAspect());
    nodes.overlayIcon = icon('mdi:phone-in-talk');
    nodes.overlayText = el('span');
    nodes.overlay = el('div', { class: 'stream-overlay' }, [nodes.overlayIcon, nodes.overlayText]);
    nodes.unlockText = el('span');
    nodes.unlockBtn = el('button', { class: 'stream-unlock', type: 'button', onclick: () => this._unlockMedia() }, [
      icon('mdi:volume-high'),
      nodes.unlockText,
    ]);
    nodes.unlockBtn.hidden = true;
    nodes.streamIcon = icon('mdi:video');
    nodes.streamText = el('span');
    nodes.streamLabel = el('div', { class: 'stream-label' }, [nodes.streamIcon, nodes.streamText]);
    nodes.micButton = el('button', { class: 'icon-button', type: 'button', onclick: () => this._toggleMic() }, [
      icon('mdi:microphone-off'),
    ]);
    nodes.soundButton = el('button', { class: 'icon-button', type: 'button', onclick: () => this._toggleSound() }, [
      icon('mdi:volume-high'),
    ]);
    nodes.streamControls = el('div', { class: 'stream-controls' }, [nodes.micButton, nodes.soundButton]);
    nodes.stream = el('div', { class: 'stream' }, [
      nodes.video,
      nodes.audio,
      nodes.overlay,
      nodes.unlockBtn,
      nodes.streamLabel,
      nodes.streamControls,
    ]);
    nodes.stream.hidden = true;

    nodes.previewImg = el('img', { class: 'preview-img', alt: '', decoding: 'async' });
    nodes.previewIcon = icon('mdi:bell-ring');
    nodes.previewText = el('span');
    nodes.preview = el(
      'button',
      {
        class: 'preview',
        type: 'button',
        onclick: () => {
          const camera = this._activeCamera(this._status());
          if (camera) this._toggleStream(camera, 'video');
        },
      },
      [nodes.previewImg, el('div', { class: 'stream-label' }, [nodes.previewIcon, nodes.previewText])],
    );
    nodes.preview.hidden = true;

    nodes.body = el('div', { class: 'body' }, [nodes.deviceWrap, nodes.preview, nodes.stream, nodes.content]);

    nodes.expander = el(
      'button',
      {
        class: 'expander',
        type: 'button',
        'aria-expanded': 'false',
        onclick: () => this._toggleHistory(),
      },
      [
        icon('mdi:history'),
        el('span', { class: 'label', text: t(hass, 'recent') }),
        el('ha-icon', { class: 'chev', icon: 'mdi:chevron-down' }),
      ],
    );
    nodes.expanderLabel = nodes.expander.querySelector('.label');
    nodes.calls = el('div', { class: 'calls' });
    nodes.showAllLabel = el('span', { text: t(hass, 'show_all') });
    nodes.showAll = el('button', { class: 'show-all', type: 'button', onclick: () => this._openAllCalls() }, [
      nodes.showAllLabel,
      el('ha-icon', { icon: 'mdi:chevron-right' }),
    ]);
    nodes.showAll.style.display = 'none';
    nodes.empty = el('div', { class: 'empty', text: t(hass, 'never') });
    nodes.empty.style.display = 'none';
    nodes.history = el('div', { class: 'history' }, [nodes.calls, nodes.showAll, nodes.empty]);
    nodes.history.hidden = true;

    // the entrance is chosen before the picture of it is looked at
    nodes.card = el('div', { class: 'card' }, [nodes.head, nodes.tabs, nodes.body, nodes.expander, nodes.history]);

    nodes.dialogImg = el('img', { alt: '' });
    nodes.dialogTitle = el('div', { class: 'dialog-title' });
    nodes.dialog = el('dialog', {}, [
      el('div', { class: 'dialog-header' }, [
        nodes.dialogTitle,
        closeButton(t(hass, 'close'), () => nodes.dialog.close()),
      ]),
      el('div', { class: 'dialog-content' }, [nodes.dialogImg]),
    ]);

    nodes.allCalls = el('div', { class: 'calls' });
    nodes.listDialog = el('dialog', {}, [
      el('div', { class: 'dialog-header' }, [
        el('div', { class: 'dialog-title', text: t(hass, 'recent') }),
        closeButton(t(hass, 'close'), () => nodes.listDialog.close()),
      ]),
      el('div', { class: 'dialog-content' }, [nodes.allCalls]),
    ]);

    this.shadowRoot.append(
      el('style', { text: STYLE }),
      el('ha-card', {}, [nodes.card, nodes.listDialog, nodes.dialog]),
    );
    this._root = nodes;
  }

  _wireKeys(deviceNode) {
    const run = (name) => {
      const found = this._found;
      switch (name) {
        case 'bt-lock':
          this._openCallingDoor(found.locks[0]);
          break;
        case 'bt-star':
          this._toggleLight(found.lights[0]);
          break;
        case 'bt-eye':
        case 'bt-answer': {
          const camera = this._activeCamera(this._status());
          if (camera) this._toggleStream(camera, 'video');
          else this._openMoreInfo(found.snapshot);
          break;
        }
        case 'bt-hangup':
          this._reject();
          break;
        default:
          break;
      }
    };
    for (const key of deviceNode.querySelectorAll(".bt-key[role='button']")) {
      const name = key.dataset.key;
      key.addEventListener('click', () => run(name));
      key.addEventListener('keydown', (ev) => this._activate(ev, () => run(name)));
    }
  }

  _activate(ev, action) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    action();
  }

  /* ---------------------------------------------------------- derived state */

  _status() {
    const hass = this._hass;
    const found = this._found;
    const ringingUnit = found.units.find((unit) => unit.doorbell && hass.states[unit.doorbell]?.state === 'on');
    const sensor = ringingUnit?.doorbell || found.doorbells.find((id) => hass.states[id]?.state === 'on');
    const atTheDoor = !!sensor;
    const ring = atTheDoor
      ? {
          sensor,
          started: hass.states[sensor].last_changed,
          session: hass.states[sensor].attributes.ringing?.session_id,
        }
      : null;
    // Only the particular ring picked up here is suppressed. A preview of
    // the same entrance, or a new ring while the sensor is still on, can
    // still be answered.
    const answered = this._answeredRing;
    const sameRing =
      ring &&
      answered &&
      ring.sensor === answered.sensor &&
      ring.started === answered.started &&
      (!ring.session || !answered.session || ring.session === answered.session);
    const ringing = atTheDoor && !(this._stream && sameRing);
    const talking = !ringing && (!!this._stream || hass.states[found.busy]?.state === 'on');
    const reachable = found.all.some((id) => hass.states[id] && hass.states[id].state !== 'unavailable');
    return {
      ringing,
      talking,
      reachable,
      active: ringing || talking,
      atTheDoor,
      ring,
      ringingUnit: ringingUnit || null,
    };
  }

  /**
   * The entrance the card is about right now. A call in progress wins, so the
   * view is not yanked away mid-conversation; then the one that is ringing,
   * because that is the event; then whichever the user picked.
   */
  _activeUnit(status) {
    const units = this._found.units;
    // a call still waiting at the door comes before a view opened by hand
    if (status.ringing && status.ringingUnit) return status.ringingUnit;
    if (this._stream) {
      const streaming = units.find((unit) => unit.camera === this._stream.entityId);
      if (streaming) return streaming;
    }
    if (status.ringingUnit) return status.ringingUnit;
    const chosen = units.find((unit) => (unit.moduleId || unit.camera || unit.doorbell) === this._selectedUnit);
    return chosen || units[0] || null;
  }

  /** The camera to answer or watch, which follows the unit that rang. */
  _activeCamera(status) {
    return this._activeUnit(status)?.camera || this._found.liveCameras[0] || null;
  }

  _primaryEntity() {
    const found = this._found;
    return found.liveCameras[0] || found.doorbells[0] || found.snapshot || found.locks[0] || found.all[0];
  }

  _deviceName() {
    const hass = this._hass;
    if (this._config.name) return this._config.name;
    const device = hass.devices?.[this._config.device_id];
    if (device) return device.name_by_user || device.name;
    const primary = hass.states[this._primaryEntity()];
    return primary?.attributes.friendly_name || 'BTicino';
  }

  /** The moment of the last call, from whichever entity reports it. */
  _lastCallDate() {
    const hass = this._hass;
    const found = this._found;
    const direct = hass.states[found.lastCall];
    if (hasValue(direct)) {
      const parsed = parseDate(direct.state);
      if (parsed) return parsed;
    }
    const snapshot = hass.states[found.snapshot];
    const stamp = snapshot?.attributes.event_time_iso;
    return parseDate(stamp);
  }

  /* ------------------------------------------------------------------ sync */

  _sync() {
    const hass = this._hass;
    const nodes = this._root;
    const config = this._config;
    const status = this._status();
    // a failed view at rest must not block Answer and Reject when a ring arrives
    if (status.atTheDoor && this._session?.state === CALL_STATE.ERROR) {
      this._stopStream();
      return;
    }
    // the call that was answered here is over: the next ring is a new one
    if (!status.atTheDoor) this._answeredRing = null;
    else if (!status.ringing) this._answeredRing = status.ring;

    const classes = ['card'];
    if (config.show_controls) classes.push('controls');
    if (status.ringing) classes.push('ringing');
    if (status.talking) classes.push('talking');
    if (!status.reachable) classes.push('offline');
    nodes.card.className = classes.join(' ');
    nodes.card.dataset.layout = config.layout;
    // readable from outside the shadow root, like the layout: a View Assist
    // view waits for the call to be over before it gives the screen back
    this.dataset.call = status.ringing ? 'ringing' : status.talking ? 'talking' : 'idle';
    const width = Number(config.device_size) || DEVICE_WIDTH[config.layout] || 140;
    nodes.card.style.setProperty('--bt-device-width', `${width}px`);
    nodes.card.style.setProperty(
      '--tile-color',
      !status.reachable
        ? 'var(--state-unavailable-color, var(--disabled-color, #bdbdbd))'
        : status.active
          ? 'var(--bt-accent)'
          : 'var(--state-inactive-color, #9e9e9e)',
    );

    this._syncStrings();

    nodes.icon.setAttribute(
      'icon',
      config.icon || (status.ringing ? 'mdi:bell-ring' : status.talking ? 'mdi:phone-in-talk' : 'mdi:doorbell-video'),
    );
    nodes.primary.textContent = this._deviceName();

    const lastCall = this._lastCallDate();
    const stateText = !status.reachable
      ? t(hass, 'unavailable')
      : status.ringing
        ? t(hass, 'ringing')
        : status.talking
          ? t(hass, 'talking')
          : t(hass, 'idle');
    // with two entrances, which one is on the line matters more than when the
    // last call was; only the two we can name for certain are written here
    const onTheLine = status.ringing
      ? status.ringingUnit
      : this._found.units.find((unit) => unit.camera && unit.camera === this._stream?.entityId) || null;
    const unitName = this._found.units.length > 1 ? onTheLine?.name : null;
    nodes.secondary.textContent = unitName
      ? `${stateText} - ${unitName}`
      : lastCall
        ? `${stateText} - ${t(hass, 'last_call')} ${relativeTime(hass, lastCall)}`
        : `${stateText} - ${t(hass, 'never')}`;

    this._syncRingingPreview(status);
    this._syncStream();
    this._syncScreen(lastCall, status);
    this._syncKeys(status);

    this._syncTabs(status);

    nodes.badges.style.display = config.show_badges ? '' : 'none';
    if (config.show_badges) this._syncBadges(lastCall);

    // once the lock reports open, the request is no longer under way
    if (this._pendingLock && LOCK_OPEN_STATES.includes(hass.states[this._pendingLock]?.state)) {
      this._clearPendingLock();
    }

    nodes.features.style.display = config.show_controls ? '' : 'none';
    if (config.show_controls) this._syncButtons(status);

    this._syncHistory(lastCall);
  }

  /** The labels written once at build time still have to follow the language. */
  _syncStrings() {
    const hass = this._hass;
    const nodes = this._root;
    const close = t(hass, 'close');
    nodes.standbyText.textContent = t(hass, 'standby');
    nodes.expanderLabel.textContent = t(hass, 'recent');
    nodes.empty.textContent = t(hass, 'never');
    nodes.listDialog.querySelector('.dialog-title').textContent = t(hass, 'recent');
    for (const button of this.shadowRoot.querySelectorAll('dialog .icon-button')) {
      button.setAttribute('aria-label', close);
      button.title = close;
    }
  }

  /**
   * A 93x55 snapshot inside the drawing is no help at the one moment it is
   * needed, so while it rings the picture takes the drawing's place.
   */
  _syncRingingPreview(status) {
    const hass = this._hass;
    const nodes = this._root;
    const unit = this._activeUnit(status);
    // the chosen entrance carries its own last frame; the event snapshot is
    // the whole home's, so it only stands in when that entrance has none
    const picture =
      hass.states[unit?.camera]?.attributes.entity_picture ||
      hass.states[this._found.snapshot]?.attributes.entity_picture;
    // a kiosk has nothing else to put on screen, so it keeps the last frame up
    const wanted = status.ringing || this._config.layout === 'kiosk';
    const show = wanted && !this._stream && !!picture;
    nodes.preview.hidden = !show;
    if (!show) return;
    if (nodes.previewImg.getAttribute('src') !== picture) nodes.previewImg.setAttribute('src', picture);
    nodes.previewIcon.setAttribute('icon', status.ringing ? 'mdi:bell-ring' : 'mdi:cctv');
    nodes.previewText.textContent = unit?.name || t(hass, status.ringing ? 'ringing' : 'standby');
    nodes.preview.setAttribute('aria-label', `${t(hass, 'answer')} - ${unit?.name || ''}`.trim());
  }

  _syncScreen(lastCall, status) {
    const hass = this._hass;
    const nodes = this._root;
    const snapshot = hass.states[this._found.snapshot];
    const picture = snapshot?.attributes.entity_picture;

    if (picture) {
      if (nodes.screenImg.getAttribute('src') !== picture) nodes.screenImg.setAttribute('src', picture);
      nodes.screenImg.style.display = '';
      nodes.screenPlaceholder.style.display = 'none';
    } else {
      nodes.screenImg.removeAttribute('src');
      nodes.screenImg.style.display = 'none';
      nodes.screenPlaceholder.style.display = '';
    }

    const stamp = status.ringing ? t(hass, 'ringing') : lastCall ? formatTime(hass, lastCall) : '';
    nodes.screenStamp.textContent = picture ? stamp : '';
    nodes.screenStamp.style.display = picture && stamp ? '' : 'none';

    const target = this._activeCamera(status) || this._found.snapshot;
    nodes.screen.setAttribute('aria-label', `${this._deviceName()} - ${t(hass, 'live')}`);
    nodes.screen.disabled = !target;
  }

  _syncKeys(status) {
    const nodes = this._root;
    const hass = this._hass;
    const found = this._found;
    const svg = nodes.device;
    const mark = (selector, on, available) => {
      const node = svg.querySelector(selector);
      if (!node) return;
      node.classList.toggle('on', !!on);
      node.classList.toggle('off', available === false);
    };
    const unlocked =
      found.locks.includes(this._entranceOpened) ||
      found.locks.some((id) => LOCK_OPEN_STATES.includes(hass.states[id]?.state));
    mark('.bt-lock', unlocked, found.locks.length > 0);
    mark(
      '.bt-star',
      found.lights.some((id) => hass.states[id]?.state === 'on'),
      found.lights.length > 0,
    );
    mark('.bt-eye', false, found.liveCameras.length > 0 || !!found.snapshot);
    mark('.bt-answer', status.talking, found.liveCameras.length > 0 || !!found.snapshot);
    mark('.bt-hangup', false, status.ringing || status.talking);

    const wifi = svg.querySelector('.bt-bell');
    if (wifi) wifi.classList.toggle('on', status.ringing);
  }

  /**
   * One tab per entrance, so a home with several of them can look at the one
   * it chooses rather than the one that happens to come first.
   */
  _syncTabs(status) {
    const nodes = this._root;
    const units = this._found.units;
    const show = this._config.show_tabs && units.length > 1;
    nodes.tabs.hidden = !show;
    if (!show) return;

    const keyOf = (unit) => unit.moduleId || unit.camera || unit.doorbell;
    const active = this._activeUnit(status);
    const activeKey = active ? keyOf(active) : null;
    const signature = units.map(keyOf).join('|');
    if (signature !== this._tabSignature) {
      nodes.tabs.innerHTML = '';
      this._tabNodes = new Map();
      units.forEach((unit, index) => {
        const label = el('span', { text: unit.name || `#${index + 1}` });
        const dot = el('div', { class: 'dot' });
        const tab = el(
          'button',
          {
            class: 'tab',
            type: 'button',
            role: 'tab',
            onclick: () => {
              this._selectedUnit = keyOf(unit);
              this._sync();
            },
          },
          [label, dot],
        );
        nodes.tabs.appendChild(tab);
        this._tabNodes.set(keyOf(unit), { tab, label, dot });
      });
      this._tabSignature = signature;
    }

    for (const unit of units) {
      const refs = this._tabNodes.get(keyOf(unit));
      if (!refs) continue;
      const selected = keyOf(unit) === activeKey;
      refs.tab.className = `tab${selected ? ' selected' : ''}`;
      refs.tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      refs.label.textContent = unit.name || '';
      // the dot marks the entrance that is ringing, selected or not
      refs.dot.hidden = !(unit.doorbell && this._hass.states[unit.doorbell]?.state === 'on');
    }
  }

  _syncBadges(lastCall) {
    const hass = this._hass;
    const nodes = this._root;
    const found = this._found;
    const badges = [];

    if (lastCall) {
      badges.push({
        key: 'last',
        icon: 'mdi:phone-clock',
        label: t(hass, 'last_call'),
        value: relativeTime(hass, lastCall),
        title: formatDateTime(hass, lastCall),
        entity: found.lastCall,
      });
    }

    const calls = hass.states[found.calls];
    if (hasValue(calls)) {
      const answered = calls.attributes.answered ?? 0;
      const missed = calls.attributes.missed ?? 0;
      const number = (value) => new Intl.NumberFormat(numberLocale(hass)).format(value);
      badges.push({
        key: 'calls',
        icon: 'mdi:phone-log',
        label: t(hass, 'calls'),
        value: missed > 0 ? `${number(calls.state)} - ${number(missed)} ${t(hass, 'missed')}` : number(calls.state),
        title: `${number(answered)} ${t(hass, 'answered')}, ${number(missed)} ${t(hass, 'missed')}`,
        entity: found.calls,
      });
    }

    const signature = badges.map((b) => b.key).join('|');
    if (this._badgeSignature !== signature) {
      nodes.badges.innerHTML = '';
      this._badgeNodes = {};
      for (const badge of badges) {
        const value = el('div', { class: 'value' });
        const node = el(
          'div',
          {
            class: 'badge',
            role: badge.entity ? 'button' : undefined,
            tabindex: badge.entity ? '0' : undefined,
            onclick: badge.entity ? () => this._openMoreInfo(badge.entity) : undefined,
            onkeydown: badge.entity ? (ev) => this._activate(ev, () => this._openMoreInfo(badge.entity)) : undefined,
          },
          [icon(badge.icon), el('div', { class: 'stack' }, [el('div', { class: 'label', text: badge.label }), value])],
        );
        if (badge.entity) node.style.cursor = 'pointer';
        nodes.badges.appendChild(node);
        this._badgeNodes[badge.key] = {
          node,
          value,
          label: node.querySelector('.label'),
          icon: node.querySelector('ha-icon'),
        };
      }
      this._badgeSignature = signature;
    }

    for (const badge of badges) {
      const refs = this._badgeNodes[badge.key];
      if (!refs) continue;
      refs.value.textContent = badge.value;
      refs.label.textContent = badge.label;
      refs.icon.setAttribute('icon', badge.icon);
      refs.node.style.setProperty('--badge-color', badge.color || 'var(--secondary-text-color)');
      if (badge.title) refs.node.title = badge.title;
    }
  }

  _syncButtons(status) {
    const hass = this._hass;
    const nodes = this._root;
    const found = this._found;
    const buttons = [];

    found.locks.slice(0, 3).forEach((id) => {
      const stateObj = hass.states[id];
      // the door's own name: the device's would fill the button and be cut
      const name = found.locks.length > 1 ? entityOwnName(hass, id) || id : t(hass, 'open_door');
      // the door only stays open for a few seconds, so the button is the receipt
      const isOpen = this._entranceOpened === id || LOCK_OPEN_STATES.includes(stateObj?.state);
      const waiting = this._pendingLock === id && !isOpen;
      buttons.push({
        key: `lock-${id}`,
        icon: isOpen ? 'mdi:lock-open-variant' : waiting ? 'mdi:dots-horizontal' : 'mdi:door-open',
        text: isOpen ? t(hass, 'door_open') : waiting ? t(hass, 'opening') : name,
        variant: isOpen ? 'success' : waiting || status.ringing ? 'tonal' : '',
        disabled: !this._entranceButton(id) && !hasValue(stateObj),
        action: () => this._openCallingDoor(id),
      });
    });

    if (found.lights.length) {
      const id = found.lights[0];
      const stateObj = hass.states[id];
      const lightOn = stateObj?.state === 'on';
      buttons.push({
        key: 'light',
        icon: lightOn ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline',
        text: t(hass, 'light'),
        variant: lightOn ? 'tonal' : '',
        disabled: !hasValue(stateObj),
        action: () => this._toggleLight(id),
      });
    }

    if (found.liveCameras.length || found.snapshot) {
      const target = this._activeCamera(status);
      const watching = this._stream?.mode === 'video' && this._stream.entityId === target;
      // the same call either way, but while it rings answering is the point
      let liveIcon = 'mdi:video-outline';
      let liveText = t(hass, 'live');
      let liveVariant = '';
      if (watching && !status.ringing) {
        liveIcon = 'mdi:phone-hangup';
        liveText = t(hass, 'hang_up');
        // on a call screen, ending the call is the red button it is on a phone
        liveVariant = this._config.layout === 'kiosk' ? 'danger' : 'tonal';
      } else if (status.ringing) {
        liveIcon = 'mdi:phone';
        liveText = t(hass, 'answer');
        liveVariant = 'success';
      }
      buttons.push({
        key: 'live',
        icon: liveIcon,
        text: liveText,
        variant: liveVariant,
        calling: liveVariant === 'success',
        disabled: !status.reachable,
        action: () => {
          // Button nodes survive state changes, so resolve the target at click time.
          const camera = this._activeCamera(this._status());
          if (camera) this._toggleStream(camera, 'video');
          else this._openMoreInfo(this._found.snapshot);
        },
      });
    }

    // Dialling the indoor monitor makes no sense while the door is ringing,
    // but a call already under way keeps its button: that is how it ends.
    const calling = this._stream?.mode === 'audio';
    const busy = status.ringing || status.talking;
    if (this._wasBusy && !busy) this._holdCallHome();
    this._wasBusy = busy;
    if (found.callHome && (calling || !busy)) {
      buttons.push({
        key: 'call-home',
        icon: calling ? 'mdi:phone-hangup' : 'mdi:home-outline',
        text: t(hass, calling ? 'hang_up' : 'call_home'),
        variant: calling ? (this._config.layout === 'kiosk' ? 'danger' : 'tonal') : '',
        disabled: !status.reachable || (this._callHomeHeld && !calling),
        action: () => this._toggleStream(found.callHome, 'audio'),
      });
    }

    if (busy && !this._stream) {
      buttons.push({
        key: 'reject',
        icon: 'mdi:phone-hangup',
        text: t(hass, 'reject'),
        variant: 'danger',
        disabled: false,
        action: () => this._reject(),
      });
    }

    for (const action of this._extraActions()) buttons.push(action);

    // On a call screen the microphone and the sound sit with the other
    // buttons, under the hand that is already there to hang up, rather than
    // in a corner of the picture.
    if (this._config.layout === 'kiosk' && this._stream) {
      const session = this._session;
      const live = session?.state === CALL_STATE.LIVE;
      const micOn = !!session?.micActive;
      const controls = [
        {
          key: 'mic',
          icon: micOn ? 'mdi:microphone' : 'mdi:microphone-off',
          text: t(hass, 'mic'),
          label: t(hass, micOn ? 'mic_on' : 'mic_off'),
          // switched off is the state worth noticing, the way a phone shows
          // mute - but only once the call is up: before that it is not muted,
          // it simply is not live yet
          variant: live && !micOn ? 'muted' : '',
          disabled: !live,
          action: () => this._toggleMic(),
        },
      ];
      if (!(this._stream.mode === 'audio' && !live)) {
        controls.push({
          key: 'sound',
          icon: this._soundOn ? 'mdi:volume-high' : 'mdi:volume-off',
          text: t(hass, 'sound'),
          label: t(hass, this._soundOn ? 'sound_on' : 'sound_off'),
          variant: this._soundOn ? '' : 'muted',
          disabled: false,
          action: () => this._toggleSound(),
        });
      }
      // the button that ends this call, known by what it is rather than by its
      // icon, which a free action is just as entitled to use
      const hangUp = buttons.findIndex((b) => b.key === (this._stream.mode === 'audio' ? 'call-home' : 'live'));
      buttons.splice(hangUp < 0 ? buttons.length : hangUp, 0, ...controls);
    }

    const signature = buttons.map((b) => b.key).join('|');
    if (this._buttonSignature !== signature) {
      nodes.features.innerHTML = '';
      this._buttonNodes = {};
      for (const button of buttons) {
        const label = el('span', { class: 'text', text: button.text });
        const node = el('button', { class: 'button', type: 'button', onclick: button.action }, [
          icon(button.icon),
          label,
        ]);
        node.title = button.label || button.text;
        node.setAttribute('aria-label', button.label || button.text);
        nodes.features.appendChild(node);
        this._buttonNodes[button.key] = { node, label, icon: node.querySelector('ha-icon') };
      }
      this._buttonSignature = signature;
      nodes.features.dataset.count = String(buttons.length);
    }

    for (const button of buttons) {
      const refs = this._buttonNodes[button.key];
      if (!refs) continue;
      refs.node.className = `button ${button.variant}${button.calling ? ' calling' : ''}`.trim();
      refs.node.disabled = button.disabled;
      refs.label.textContent = button.text;
      refs.icon.setAttribute('icon', button.icon);
      refs.node.title = button.label || button.text;
      refs.node.setAttribute('aria-label', button.label || button.text);
      // the flash confirms a door release, nothing else
      const justOpened = button.key.startsWith('lock-') && button.variant === 'success' && refs.variant !== 'success';
      if (justOpened) {
        refs.node.classList.remove('flash');
        void refs.node.offsetWidth; // restart the animation
        refs.node.classList.add('flash');
      }
      refs.variant = button.variant;
    }
  }

  /* ---------------------------------------------------------- live stream */

  _maybeAutoAnswer() {
    if (!this._config.auto_answer) return;

    let href;
    let params;
    try {
      href = window.location.href;
      params = new URLSearchParams(window.location.search);
    } catch {
      return;
    }
    const wanted = params.get(AUTO_ANSWER_PARAM);
    if (!wanted) {
      lastAutoAnswerUrl = null;
      return;
    }
    if (lastAutoAnswerUrl === href) return;

    const found = this._found;
    const mode = found.liveCameras.includes(wanted) ? 'video' : found.callHome === wanted ? 'audio' : null;
    if (!mode) return; // the link names a camera another card owns

    lastAutoAnswerUrl = href;
    // drop the parameter, so going back or reloading does not call again
    params.delete(AUTO_ANSWER_PARAM);
    const query = params.toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    try {
      window.history.replaceState(null, '', next);
      if (window.location.href !== href) lastAutoAnswerUrl = null;
    } catch {
      /* the call matters more than a tidy address bar */
    }
    setTimeout(() => {
      if (!this._root || this._detached) return;
      const status = this._status();
      if (!this._stream || (status.ringing && mode === 'video' && this._activeCamera(status) === wanted)) {
        this._toggleStream(wanted, mode, true);
      }
    }, 300);
  }

  _toggleStream(entityId, mode, autoAnswered = false) {
    if (!entityId) return;
    const status = this._status();
    const answering = status.ringing && mode === 'video' && this._activeCamera(status) === entityId;
    if (this._stream && this._stream.entityId === entityId && !answering) {
      this._stopStream();
      return;
    }
    // A new offer is required to pick up the ring, even if its camera was
    // already streaming. _startStream releases the preview before opening it.
    this._answeredRing = answering ? status.ring : null;
    this._autoAnswered = autoAnswered;
    this._startStream(entityId, mode);
  }

  _startStream(entityId, mode) {
    this._stopSession();
    this._autoplayBlocked = false;
    const session = new BticinoCallSession(this._hass, {
      entityId,
      // the indoor monitor has no camera, so Call Home stays voice only
      wantsVideo: mode === 'video',
      hangUpInBackground: this._config.hang_up_in_background,
      onState: () => {
        if (this._session !== session) return;
        // while somebody is still at the door, drop the failed attempt so Answer and Reject come back
        if (session.state === CALL_STATE.ERROR && this._status().atTheDoor) {
          const message = session.error
            ? `${t(this._hass, 'call_failed')} - ${session.error}`
            : t(this._hass, 'call_failed');
          fireEvent(this, 'hass-notification', { message });
          this._stopStream();
          return;
        }
        if (this._root) this._syncStream();
      },
      canReconnect: () => {
        const status = this._status();
        return !status.ringing || this._activeCamera(status) !== entityId;
      },
      onEnded: (key) => {
        if (this._session !== session) return;
        if (key) session.onNotice(key);
        this._stopStream();
      },
      onNotice: (key) => {
        // a refusal that lands after the hang-up belongs to a call that is over
        if (this._session === session) fireEvent(this, 'hass-notification', { message: t(this._hass, key) });
      },
    });
    this._session = session;
    this._stream = { entityId, mode };
    this._soundOn = true;
    session.start();
    this._sync();
  }

  _stopStream() {
    this._stopSession();
    this._stream = null;
    this._answeredRing = null;
    this._autoAnswered = false;
    this._autoplayBlocked = false;
    if (this._root) this._sync();
  }

  _stopSession() {
    if (!this._session) return;
    const session = this._session;
    this._session = null;
    session.onState = () => {};
    session.stop();
    if (this._root) {
      this._root.video.srcObject = null;
      this._root.audio.srcObject = null;
      this._root.stream.style.removeProperty('--bt-video-aspect');
    }
  }

  /** Size the player to what the device sends, so nothing is letterboxed. */
  _applyVideoAspect() {
    const video = this._root?.video;
    if (!video?.videoWidth || !video?.videoHeight) return;
    this._root.stream.style.setProperty('--bt-video-aspect', `${video.videoWidth} / ${video.videoHeight}`);
  }

  _unlockMedia() {
    this._autoplayBlocked = false;
    this._autoAnswered = false;
    this._soundOn = true;
    this._session?._audioCtx?.resume?.()?.catch(() => {});
    if (this._session) {
      this._session.reacquireMic();
    }
    this._syncStream(true);
  }

  _toggleMic() {
    this._autoAnswered = false;
    this._session?.setMic(!this._session.micActive);
  }

  _toggleSound() {
    this._autoplayBlocked = false;
    this._autoAnswered = false;
    this._soundOn = !this._soundOn;
    this._session?._audioCtx?.resume?.()?.catch(() => {});
    this._syncStream(true);
  }

  _syncStream(resumeAudio = false) {
    // on a call screen the call's controls are buttons in the row, so the row
    // follows every change of the call, not only the player
    if (this._config.layout === 'kiosk' && this._config.show_controls) this._syncButtons(this._status());
    const hass = this._hass;
    const nodes = this._root;
    const stream = this._stream;
    const session = this._session;

    nodes.stream.hidden = !stream;
    nodes.deviceWrap.hidden = !!stream || !nodes.preview.hidden;
    if (!stream || !session) return;

    const audioOnly = stream.mode === 'audio';
    nodes.stream.className = audioOnly ? 'stream audio' : 'stream';

    if (nodes.video.srcObject !== session.stream) nodes.video.srcObject = session.stream;
    const hasVideo = !audioOnly && session.stream.getVideoTracks().length > 0;
    // keep the player in the layout while it connects, so the card does not
    // collapse and then jump back open when the first frame lands
    nodes.video.hidden = audioOnly;
    if (hasVideo && nodes.video.paused) nodes.video.play?.()?.catch(() => {});
    const played = syncCallAudio(
      nodes.audio,
      session.state === CALL_STATE.ERROR ? null : session.stream,
      !this._soundOn,
      resumeAudio,
    );
    played?.catch?.((err) => {
      if (this._session !== session || !this._root) return;
      // only a refused autoplay needs a tap; a play() aborted because a
      // reconnect put a new stream in the player must keep the sound on
      if (err?.name !== 'NotAllowedError' || nodes.audio.muted) return;
      this._soundOn = false;
      this._autoplayBlocked = true;
      this._syncStream();
    });

    const live = session.state === CALL_STATE.LIVE;
    if (nodes.unlockBtn) {
      nodes.unlockText.textContent = t(hass, 'tap_for_audio');
      nodes.unlockBtn.hidden = !(
        live &&
        (this._autoplayBlocked || (this._autoAnswered && (!this._soundOn || !session.micActive)))
      );
    }
    let overlayIcon = 'mdi:phone-in-talk';
    let overlayText = '';
    let pulsing = false;
    if (session.state === CALL_STATE.ERROR) {
      overlayIcon = 'mdi:phone-alert';
      overlayText = `${t(hass, 'call_failed')} - ${session.error || ''}`.trim();
    } else if (session.state === CALL_STATE.CONNECTING || session.state === CALL_STATE.RECONNECTING) {
      overlayIcon = 'mdi:loading';
      overlayText = t(hass, session.state);
      pulsing = true;
    } else if (audioOnly || !hasVideo) {
      overlayText = t(hass, 'audio_only');
    }
    // the warning belongs where it helps: while the call is not up
    if (!isChromium() && !live) {
      const warning = t(hass, 'browser_warning');
      overlayText = overlayText ? `${overlayText} - ${warning}` : warning;
    }

    nodes.overlay.hidden = hasVideo && live && overlayText === '';
    nodes.overlay.className = pulsing ? 'stream-overlay pulsing' : 'stream-overlay';
    nodes.overlayIcon.setAttribute('icon', overlayIcon);
    nodes.overlayText.textContent = overlayText;

    nodes.streamIcon.setAttribute('icon', audioOnly ? 'mdi:phone-in-talk' : 'mdi:video');
    nodes.streamText.textContent = t(hass, audioOnly ? 'audio_only' : 'live_now');
    nodes.streamLabel.hidden = !live;

    const micOn = !!session.micActive;
    nodes.micButton.className = `icon-button${micOn ? ' on' : ''}`;
    nodes.micButton.querySelector('ha-icon').setAttribute('icon', micOn ? 'mdi:microphone' : 'mdi:microphone-off');
    nodes.micButton.setAttribute('aria-label', t(hass, micOn ? 'mic_on' : 'mic_off'));
    nodes.micButton.title = t(hass, micOn ? 'mic_on' : 'mic_off');
    nodes.micButton.disabled = !live;

    nodes.soundButton.className = `icon-button${this._soundOn ? ' on' : ''}`;
    nodes.soundButton
      .querySelector('ha-icon')
      .setAttribute('icon', this._soundOn ? 'mdi:volume-high' : 'mdi:volume-off');
    nodes.soundButton.setAttribute('aria-label', t(hass, this._soundOn ? 'sound_on' : 'sound_off'));
    nodes.soundButton.title = t(hass, this._soundOn ? 'sound_on' : 'sound_off');
    nodes.soundButton.hidden = audioOnly && !live;
  }

  /**
   * Buttons the user added in the config, for anything the integration does
   * not own: a gate on another system, a scene, a script.
   */
  _extraActions() {
    const hass = this._hass;
    const configured = Array.isArray(this._config.actions) ? this._config.actions : [];
    return configured
      .filter((action) => action && action.entity)
      .slice(0, 6)
      .map((action) => {
        const stateObj = hass.states[action.entity];
        const domain = action.entity.split('.')[0];
        return {
          key: `extra-${action.entity}`,
          icon: action.icon || stateObj?.attributes.icon || 'mdi:gesture-tap-button',
          text: action.name || entityOwnName(hass, action.entity) || action.entity,
          variant: ACTIVE_STATES.has(stateObj?.state) ? 'tonal' : '',
          // a button or a scene stays "unknown" until its first use
          disabled: !stateObj || stateObj.state === 'unavailable',
          action: () => this._runAction(action, domain),
        };
      });
  }

  _runAction(action, domain) {
    if (action.service) {
      const [serviceDomain, service] = action.service.includes('.')
        ? action.service.split('.')
        : [domain, action.service];
      this._call(serviceDomain, service, { entity_id: action.entity });
      return;
    }
    // a lock may or may not have a latch, so reuse what the door button does
    if (domain === 'lock') {
      this._openDoor(action.entity);
      return;
    }
    const [serviceDomain, service] = (ACTION_SERVICES[domain] || 'homeassistant.toggle').split('.');
    this._call(serviceDomain, service, { entity_id: action.entity });
  }

  /* --------------------------------------------------------------- actions */

  async _call(domain, service, data) {
    try {
      await this._hass.callService(domain, service, data);
      return true;
    } catch (err) {
      fireEvent(this, 'hass-notification', { message: err?.message ?? String(err) });
      return false;
    }
  }

  /**
   * The button that opens the entrance that calls, when "Open" should use it.
   *
   * A lock always opens its own door, and the entrance that calls may have
   * none: an inner door the cloud does not list rings like the gate, and its
   * visitor would see the gate open. The integration makes its button
   * available only while exactly one entrance rings or talks. With more than
   * one lock on the card each button names its door, and opens that one.
   */
  _entranceButton(lockId) {
    const { locks, openEntrance } = this._found;
    // a lock set by hand stays that lock, even if it is one of this intercom's own locks
    if (!openEntrance || locks.length !== 1 || this._config.lock_entity) return null;
    const { entities } = this._hass;
    const lock = entities?.[lockId];
    if (lock?.platform !== DOMAIN || !lock.device_id || lock.device_id !== entities[openEntrance]?.device_id) {
      return null;
    }
    const state = this._hass.states[openEntrance]?.state;
    return state && state !== 'unavailable' ? openEntrance : null;
  }

  async _openCallingDoor(lockId) {
    const button = this._entranceButton(lockId);
    if (!button) {
      this._openDoor(lockId);
      return;
    }
    this._waitForDoor(lockId);
    const opened = await this._call('button', 'press', { entity_id: button });
    this._clearPendingLock();
    if (this._detached) return;
    if (opened) {
      // no entity tells that this door is open: the receipt lasts as long as a lock's
      this._entranceOpened = lockId;
      clearTimeout(this._entranceOpenedTimer);
      this._entranceOpenedTimer = setTimeout(() => {
        this._entranceOpened = null;
        if (this._root) this._sync();
      }, DOOR_OPENED_HOLD);
    }
    if (this._root) this._sync();
  }

  _openDoor(entityId) {
    if (!entityId) return;
    const stateObj = this._hass.states[entityId];
    const supportsOpen = (stateObj?.attributes.supported_features || 0) & 1;
    this._waitForDoor(entityId);
    this._call('lock', supportsOpen ? 'open' : 'unlock', { entity_id: entityId });
  }

  /** Show it as under way at once, and give up on that if no state follows. */
  _waitForDoor(entityId) {
    this._pendingLock = entityId;
    clearTimeout(this._pendingLockTimer);
    this._pendingLockTimer = setTimeout(() => {
      this._clearPendingLock();
      if (this._root) this._sync();
    }, 5000);
    this._sync();
  }

  _clearPendingLock() {
    this._pendingLock = null;
    clearTimeout(this._pendingLockTimer);
    this._pendingLockTimer = null;
  }

  _toggleLight(entityId) {
    if (!entityId) return;
    this._call('light', 'toggle', { entity_id: entityId });
  }

  /** Call Home comes up where Reject was: a second tap would ring the house. */
  _holdCallHome() {
    this._callHomeHeld = true;
    clearTimeout(this._callHomeTimer);
    this._callHomeTimer = setTimeout(() => {
      this._callHomeHeld = false;
      if (this._root) this._sync();
    }, CALL_HOME_HOLD);
  }

  _reject() {
    // two entrances can ring together: name the one on screen
    const session_id = this._status().ring?.session;
    // the service sends a terminate, which tears the session down anyway
    if (this._stream) this._stopStream();
    this._call(DOMAIN, 'reject_call', session_id ? { session_id } : {});
  }

  _openMoreInfo(entityId) {
    if (!entityId) return;
    fireEvent(this, 'hass-more-info', { entityId });
  }

  /* ---------------------------------------------------------- recent calls */

  _toggleHistory() {
    this._expanded = !this._expanded;
    // Nothing is fetched until someone asks to see it.
    if (this._expanded && this._historyKey === null) this._loadHistory();
    this._syncHistory(this._lastCallDate());
  }

  _syncHistory(lastCall) {
    const nodes = this._root;
    if (!this._config.show_history) {
      nodes.expander.hidden = true;
      nodes.history.hidden = true;
      return;
    }
    nodes.expander.hidden = false;
    nodes.expander.setAttribute('aria-expanded', this._expanded ? 'true' : 'false');

    const key = lastCall ? lastCall.toISOString() : 'none';
    if (key !== this._historyKey && this._expanded) {
      this._historyKey = key;
      this._loadHistory();
    }
    this._paintHistory();
  }

  async _loadHistory() {
    const hass = this._hass;
    if (this._historyBusy || !hass?.callWS) return;
    this._historyBusy = true;
    try {
      // The integration serves the log already signed, so one call is enough.
      const entryId = hass.devices?.[this._config.device_id]?.config_entries?.[0];
      const message = { type: `${DOMAIN}/history`, limit: HISTORY_LIMIT };
      if (entryId) message.entry_id = entryId;
      const result = await hass.callWS(message);
      this._history = (result?.events || []).filter((event) => event.timestamp);
      this._historyKey = this._lastCallDate()?.toISOString() ?? 'none';
    } catch {
      this._history = [];
    } finally {
      this._historyBusy = false;
      if (this._root) this._paintHistory();
    }
  }

  /** How a stored call reads: answered, missed, or still open. */
  _outcome(event) {
    const hass = this._hass;
    if (event.answered === true) {
      return {
        key: 'answered',
        label: t(hass, 'call_answered'),
        icon: 'mdi:phone-check',
        color: 'var(--success-color, #43a047)',
      };
    }
    if (event.answered === false) {
      return {
        key: 'missed',
        label: t(hass, 'call_missed'),
        icon: 'mdi:phone-missed',
        color: 'var(--error-color, #db4437)',
      };
    }
    return {
      key: 'open',
      label: t(hass, 'call_open'),
      icon: 'mdi:phone-incoming',
      color: 'var(--secondary-text-color)',
    };
  }

  /** The time alone for calls from today, the date as well for older ones. */
  _callWhen(date) {
    const hass = this._hass;
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    return sameDay ? formatTime(hass, date) : formatDateTime(hass, date);
  }

  _paintHistory() {
    const nodes = this._root;
    const events = this._history;
    nodes.history.hidden = !this._expanded;
    if (!this._expanded) return;

    const loaded = Array.isArray(events);
    nodes.empty.style.display = loaded && !events.length ? '' : 'none';
    if (!loaded || !events.length) {
      nodes.calls.innerHTML = '';
      this._listSignature = null;
      return;
    }
    const signature = events.map((e) => `${e.event_id}:${e.answered}`).join('|');
    const more = events.length > HISTORY_PREVIEW;
    nodes.showAll.style.display = more ? '' : 'none';
    nodes.showAllLabel.textContent = more
      ? `${t(this._hass, 'show_all')} (${events.length})`
      : t(this._hass, 'show_all');

    if (signature !== this._listSignature) {
      this._renderCalls(nodes.calls, events.slice(0, HISTORY_PREVIEW));
      this._listSignature = signature;
    }
    if (nodes.listDialog.open) this._renderCalls(nodes.allCalls, events);
  }

  /** One row per call: snapshot, outcome, when. */
  _renderCalls(container, events) {
    container.innerHTML = '';
    for (const event of events) {
      const outcome = this._outcome(event);
      const when = this._callWhen(new Date(event.timestamp * 1000));
      const picture = event.vignette || event.snapshot;
      const row = el('button', { class: 'call', type: 'button', onclick: () => this._openShot(event) }, [
        picture
          ? el('img', { class: 'thumb', src: picture, alt: '', loading: 'lazy', decoding: 'async' })
          : el('div', { class: 'no-thumb' }, [icon(outcome.icon)]),
        el('div', { class: 'info' }, [
          el('div', { class: 'outcome' }, [icon(outcome.icon), el('span', { text: outcome.label })]),
          el('div', { class: 'where', text: event.module_name || event.module_id || '' }),
        ]),
        el('div', { class: 'when', text: when }),
      ]);
      row.style.setProperty('--call-color', outcome.color);
      row.setAttribute('aria-label', `${outcome.label} - ${when}`);
      container.appendChild(row);
    }
  }

  _openAllCalls() {
    const nodes = this._root;
    this._renderCalls(nodes.allCalls, this._history || []);
    if (typeof nodes.listDialog.showModal === 'function') nodes.listDialog.showModal();
  }

  _openShot(event) {
    const nodes = this._root;
    const picture = event.snapshot || event.vignette;
    if (!picture) return;
    const outcome = this._outcome(event);
    const when = this._callWhen(new Date(event.timestamp * 1000));
    nodes.dialogTitle.textContent = `${outcome.label} - ${when}`;
    nodes.dialogImg.setAttribute('src', picture);
    if (typeof nodes.dialog.showModal === 'function') nodes.dialog.showModal();
  }
}

/* ------------------------------------------------------------------ editor */

/** ha-form is defined by the first core editor that loads, so load one. */
async function loadHaForm() {
  if (customElements.get('ha-form')) return;
  try {
    const helpers = await window.loadCardHelpers?.();
    const card = await helpers?.createCardElement({ type: 'entities', entities: [] });
    await card?.constructor?.getConfigElement?.();
  } catch {
    /* the editor simply stays empty until ha-form shows up */
  }
}

const editorSchema = (hass, config) => [
  { name: 'device_id', required: true, selector: { device: { filter: { integration: DOMAIN } } } },
  {
    type: 'grid',
    name: '',
    schema: [
      { name: 'name', selector: { text: {} } },
      { name: 'icon', selector: { icon: {} } },
    ],
  },
  {
    name: 'layout',
    selector: {
      select: {
        mode: 'dropdown',
        options: [
          { value: 'compact', label: te(hass, 'layout_compact') },
          { value: 'panel', label: te(hass, 'layout_panel') },
          { value: 'device', label: te(hass, 'layout_device') },
          { value: 'kiosk', label: te(hass, 'layout_kiosk') },
        ],
      },
    },
  },
  { name: 'color', selector: { ui_color: { include_none: false } } },
  // the size only means something while the drawing is on screen
  ...(config.layout === 'compact'
    ? []
    : [
        {
          name: 'device_size',
          selector: {
            number: { min: 80, max: 320, step: 10, mode: 'slider', unit_of_measurement: 'px' },
          },
        },
      ]),
  {
    name: 'appearance',
    type: 'expandable',
    flatten: true,
    title: te(hass, 'appearance'),
    iconPath: 'M12,18.54L19.37,12.8L21,14.07L12,21.07L3,14.07L4.62,12.81L12,18.54M12,16L3,9L12,2L21,9L12,16Z',
    schema: [
      { name: 'show_badges', selector: { boolean: {} } },
      { name: 'show_controls', selector: { boolean: {} } },
      { name: 'show_history', selector: { boolean: {} } },
      { name: 'show_tabs', selector: { boolean: {} } },
      { name: 'auto_answer', selector: { boolean: {} } },
      { name: 'hang_up_in_background', selector: { boolean: {} } },
    ],
  },
  {
    name: 'entities',
    type: 'expandable',
    flatten: true,
    title: te(hass, 'entities'),
    iconPath:
      'M3,5H9V11H3V5M5,7V9H7V7H5M11,7H21V9H11V7M11,15H21V17H11V15M5,20L1.5,16.5L2.91,15.09L5,17.17L9.59,12.59L11,14L5,20Z',
    schema: [
      { name: 'camera_entity', selector: { entity: { filter: { integration: DOMAIN, domain: 'camera' } } } },
      { name: 'lock_entity', selector: { entity: { filter: { integration: DOMAIN, domain: 'lock' } } } },
      { name: 'light_entity', selector: { entity: { filter: { integration: DOMAIN, domain: 'light' } } } },
      // a list of { entity, name?, icon?, service? }, edited as YAML
      { name: 'actions', selector: { object: {} } },
    ],
  },
];

class Bticino100xCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() {
    loadHaForm()
      .then(() => customElements.whenDefined('ha-form'))
      .then(() => this._render());
  }

  _render() {
    if (!this._hass || !this._config || !customElements.get('ha-form')) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.addEventListener('value-changed', (ev) => {
        const config = { ...ev.detail.value };
        for (const [key, value] of Object.entries(DEFAULTS)) if (config[key] === value) delete config[key];
        // a size that matches the layout's own default adds nothing to the YAML
        const fallback = DEVICE_WIDTH[config.layout || DEFAULTS.layout] || 140;
        if (config.layout === 'compact' || Number(config.device_size) === fallback) delete config.device_size;
        for (const key of Object.keys(config)) if (config[key] === '' || config[key] === undefined) delete config[key];
        fireEvent(this, 'config-changed', { config });
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    const data = { ...DEFAULTS, ...this._config };
    data.device_size = Number(data.device_size) || DEVICE_WIDTH[data.layout] || 140;
    this._form.data = data;
    this._form.schema = editorSchema(this._hass, data);
    this._form.computeLabel = (schema) => te(this._hass, schema.name) || schema.name;
  }
}

/* ------------------------------------------------------------ registration */

/**
 * Home Assistant swaps window.customElements for a polyfilled registry while
 * it boots, so an element defined too early is unknown to the dashboard.
 */
const define = () => {
  const registry = window.customElements;
  if (!registry.get(CARD_TYPE)) registry.define(CARD_TYPE, Bticino100xCard);
  if (!registry.get(EDITOR_TYPE)) registry.define(EDITOR_TYPE, Bticino100xCardEditor);
};

if (window.customElements.get('home-assistant') || window.customElements.get('hc-main')) {
  define();
} else {
  Promise.race([
    window.customElements.whenDefined('home-assistant'),
    window.customElements.whenDefined('hc-main'),
    new Promise((resolve) => setTimeout(resolve, 30000)),
  ]).then(define);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === CARD_TYPE)) {
  window.customCards.push({
    type: CARD_TYPE,
    name: 'BTicino Classe 100X',
    description: 'Status, door release and recent calls of a BTicino intercom, with the monitor drawn above it.',
    preview: true,
    documentationURL: 'https://github.com/k-the-hidden-hero/bticino_ha_extras#bticino-classe-100x-card',
  });
}

console.info(`%c BTICINO-100X-CARD %c ${VERSION} `, 'color: #fff; background: #0a8acd; font-weight: 500', '');

// t is exported so the demo can speak the card's own language
export { Bticino100xCard, Bticino100xCardEditor, t };
