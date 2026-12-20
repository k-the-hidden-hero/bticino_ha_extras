// Every entity of the integration belongs to the bridge device, so Home
// Assistant writes each friendly_name as "<device> <entity>". The 100X card
// labelled its buttons and its entrance tabs with that whole name, which a
// button cuts to "BTicino ...": two doors could not be told apart (#23).

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';

import { entityOwnName } from '../src/shared/entity-name.js';

const window = new Window({ url: 'http://localhost/' });
for (const key of ['document', 'customElements', 'HTMLElement', 'CustomEvent', 'Event', 'Node']) {
  globalThis[key] = window[key];
}
globalThis.window = window;
// the card registers itself once Home Assistant's own element exists
window.customElements.define('home-assistant', class extends window.HTMLElement {});

const cardFile = process.env.CARD_FILE || path.resolve('src/bticino-100x-card.js');
await import(pathToFileURL(cardFile).href);

const DEVICE = 'bridge-device';

function hassWith(entities, { device = { name: 'BTicino Intercom - Home', name_by_user: 'BTicino Citofono' } } = {}) {
  const hass = {
    language: 'en',
    entities: {},
    devices: { [DEVICE]: { id: DEVICE, ...device } },
    states: {},
    callWS: async () => ({ events: [] }),
    callService: async () => {},
  };
  for (const { id, name, friendly, attributes = {}, state = 'locked' } of entities) {
    hass.entities[id] = { entity_id: id, platform: 'bticino_intercom', device_id: DEVICE, name };
    hass.states[id] = { entity_id: id, state, attributes: { friendly_name: friendly, ...attributes } };
  }
  return hass;
}

const LOCKS = [
  { id: 'lock.bticino_citofono_cancelletto', name: 'Cancelletto', friendly: 'BTicino Citofono Cancelletto' },
  { id: 'lock.bticino_citofono_porta_vetri', name: 'Porta vetri', friendly: 'BTicino Citofono Porta vetri' },
];

test('the name comes from Home Assistant when its frontend can tell it', () => {
  const hass = hassWith(LOCKS);
  const asked = [];
  hass.formatEntityName = (stateObj, name) => {
    asked.push(name);
    return 'Cancelletto (HA)';
  };
  assert.equal(entityOwnName(hass, LOCKS[0].id), 'Cancelletto (HA)');
  assert.deepEqual(asked, [{ type: 'entity' }]);
});

test('Home Assistant 2025.10 takes the name type as a string and answers an object with nothing', () => {
  const hass = hassWith(LOCKS);
  hass.formatEntityName = (stateObj, type) => (type === 'entity' ? 'unexpected' : '');
  assert.equal(entityOwnName(hass, LOCKS[0].id), 'Cancelletto');
});

test('without the helper, the registry name is the entity part', () => {
  assert.equal(entityOwnName(hassWith(LOCKS), LOCKS[1].id), 'Porta vetri');
});

test('without a registry name, the device name is taken off the front of friendly_name', () => {
  const hass = hassWith(LOCKS.map(({ id, friendly }) => ({ id, friendly })));
  assert.equal(entityOwnName(hass, LOCKS[0].id), 'Cancelletto');
  // an older registry name may still carry the device in front
  const prefixed = hassWith([{ ...LOCKS[1], name: 'bticino citofono: Porta vetri' }]);
  assert.equal(entityOwnName(prefixed, LOCKS[1].id), 'Porta vetri');
});

test('a name the device is not in front of, or that is only the device, is kept whole', () => {
  const hass = hassWith([
    { id: 'lock.gate', friendly: 'Garden gate' },
    { id: 'lock.main', friendly: 'BTicino Citofono' },
  ]);
  assert.equal(entityOwnName(hass, 'lock.gate'), 'Garden gate');
  assert.equal(entityOwnName(hass, 'lock.main'), 'BTicino Citofono');
  assert.equal(entityOwnName(hass, 'lock.missing'), null);
});

function makeCard(hass, config = {}) {
  const card = document.createElement('bticino-100x-card');
  document.body.appendChild(card);
  card.setConfig({ type: 'custom:bticino-100x-card', device_id: DEVICE, ...config });
  card.hass = hass;
  return card;
}

const texts = (card, selector) => [...card.shadowRoot.querySelectorAll(selector)].map((n) => n.textContent.trim());

test('two lock buttons are labelled with the names of their doors', (t) => {
  const card = makeCard(hassWith(LOCKS));
  // detaching stops the card's minute tick, which would keep the test alive
  t.after(() => card.remove());
  const labels = texts(card, '.button .text');
  assert.ok(labels.includes('Cancelletto'), labels.join(', '));
  assert.ok(labels.includes('Porta vetri'), labels.join(', '));
});

test('the entrance tabs and a free action without a name drop the device name too', (t) => {
  const entrance = (id, module, name) => [
    {
      id: `camera.${id}`,
      name,
      friendly: `BTicino Citofono ${name}`,
      state: 'idle',
      attributes: { supported_features: 2, module_id: module },
    },
    {
      id: `binary_sensor.${id}_call`,
      name,
      friendly: `BTicino Citofono ${name}`,
      state: 'off',
      attributes: { device_class: 'sound', module_id: module },
    },
  ];
  const hass = hassWith([...entrance('ingresso', 'm1', 'Ingresso'), ...entrance('garage', 'm2', 'Garage'), LOCKS[0]]);
  const card = makeCard(hass, { show_tabs: true, actions: [{ entity: LOCKS[0].id }] });
  t.after(() => card.remove());
  assert.deepEqual(texts(card, '.tab span'), ['Ingresso', 'Garage']);
  assert.ok(texts(card, '.button .text').includes('Cancelletto'));
});
