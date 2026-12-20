/**
 * The name of an entity without the name of its device.
 *
 * Every entity of the integration belongs to the bridge device, so Home
 * Assistant writes each friendly_name as "<device> <entity>": "BTicino
 * Citofono Cancelletto" for a lock the user named "Cancelletto". A button has
 * room for the second part only, and that is the part that tells two doors
 * apart.
 */

// what Home Assistant's frontend accepts between a device name and the rest
const SEPARATORS = [' ', ': ', ' - '];

function stripDeviceName(name, deviceName) {
  if (!name || !deviceName) return null;
  const lower = name.toLowerCase();
  for (const separator of SEPARATORS) {
    const prefix = `${deviceName}${separator}`.toLowerCase();
    if (lower.startsWith(prefix) && name.length > prefix.length) return name.slice(prefix.length);
  }
  return null;
}

/** @returns {string|null} null when the entity has no state */
export function entityOwnName(hass, entityId) {
  const stateObj = entityId ? hass?.states?.[entityId] : null;
  if (!stateObj) return null;

  // Home Assistant 2025.11 and later know the name parts best. 2025.10 had the
  // same method taking the part as a string, and answers this form with an
  // empty string, so an empty answer falls through to the code below.
  if (typeof hass.formatEntityName === 'function') {
    const name = hass.formatEntityName(stateObj, { type: 'entity' });
    if (typeof name === 'string' && name) return name;
  }

  const entry = hass.entities?.[entityId];
  const device = entry?.device_id ? hass.devices?.[entry.device_id] : null;
  const deviceName = device?.name_by_user || device?.name || null;
  const friendly = stateObj.attributes?.friendly_name || entityId;
  // the registry holds the entity's own name; an older one may still have the
  // device in front of it
  const name = entry?.name || friendly;
  return stripDeviceName(name, deviceName) || name;
}
