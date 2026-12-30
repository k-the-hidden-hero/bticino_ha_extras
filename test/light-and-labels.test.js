// Two settings for homes the defaults do not fit: `show_light: false` leaves
// out the stair light button of an installation that has no use for it, and
// `labels` replaces any of the card's own words, such as "Last call" for a
// household that only ever gets rings at the gate.

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';

const window = new Window({ url: 'http://localhost/' });
for (const key of ['document', 'customElements', 'HTMLElement', 'CustomEvent', 'Event', 'Node', 'MediaStream']) {
  globalThis[key] = window[key];
}
globalThis.window = window;
window.customElements.define('home-assistant', class extends window.HTMLElement {});

const cardFile = process.env.CARD_FILE || path.resolve('src/bticino-100x-card.js');
await import(pathToFileURL(cardFile).href);

const DEVICE = 'bridge-device';

function hass() {
  const entity = (entity_id) => ({ entity_id, platform: 'bticino_intercom', device_id: DEVICE });
  return {
    language: 'en',
    entities: {
      'camera.gate': entity('camera.gate'),
      'binary_sensor.gate_call': entity('binary_sensor.gate_call'),
      'light.stairs': entity('light.stairs'),
    },
    devices: {},
    states: {
      'camera.gate': {
        entity_id: 'camera.gate',
        state: 'idle',
        attributes: { supported_features: 2, module_id: 'gate', friendly_name: 'Gate' },
      },
      'binary_sensor.gate_call': {
        entity_id: 'binary_sensor.gate_call',
        state: 'off',
        last_changed: '2026-12-23T12:00:00Z',
        attributes: { device_class: 'sound', module_id: 'gate', friendly_name: 'Gate' },
      },
      'light.stairs': { entity_id: 'light.stairs', state: 'off', attributes: { friendly_name: 'Stairs' } },
    },
    callWS: async () => ({ events: [] }),
    callService: async () => {},
  };
}

function makeCard(extra = {}) {
  const card = document.createElement('bticino-100x-card');
  card._startStream = (entityId, mode) => {
    card._stream = { entityId, mode };
  };
  document.body.appendChild(card);
  card.setConfig({ type: 'custom:bticino-100x-card', device_id: DEVICE, ...extra });
  card.hass = hass();
  return card;
}

test('the stair light button is there by default and gone with show_light: false', (t) => {
  const shown = makeCard();
  t.after(() => shown.remove());
  assert.ok(shown._buttonNodes.light, 'the light of the device gets its button');

  const hidden = makeCard({ show_light: false });
  t.after(() => hidden.remove());
  assert.equal(hidden._buttonNodes.light, undefined);
  assert.ok(hidden._buttonNodes.live, 'the other buttons stay');
});

test('labels replaces the words it names and leaves the others alone', (t) => {
  const card = makeCard({ labels: { live: 'Video', recent: 'Recent rings' } });
  t.after(() => card.remove());
  assert.equal(card._buttonNodes.live.node.title, 'Video');
  const words = [...card.shadowRoot.querySelectorAll('span')].map((node) => node.textContent);
  assert.ok(words.includes('Recent rings'), 'the history row takes the new wording');
  assert.ok(!words.includes('Recent calls'), 'the default wording is gone');
  assert.equal(card._buttonNodes.light.node.title, 'Stair light', 'a word not in labels keeps its default');
});
