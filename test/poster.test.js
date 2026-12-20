// The idle card shows the camera's last frame behind the video. It signed a
// new camera_proxy path on every hass update, that is on every state change
// in the instance, and every new signature made the browser download the
// picture again and redraw the background: about once a second on a busy
// instance, and a visible blink while a call connects (#22).

import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';

const window = new Window({ url: 'https://ha.example.test/' });
for (const key of ['document', 'customElements', 'HTMLElement', 'CustomEvent', 'Event', 'Node']) {
  globalThis[key] = window[key];
}
globalThis.window = window;
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });

// Each picture the card preloads; the test decides when it loads or fails.
const images = [];
globalThis.Image = class {
  constructor() {
    images.push(this);
  }
};
const loadImage = (img) => img.onload?.();
const failImage = (img) => img.onerror?.();

await import(pathToFileURL(process.env.CARD_FILE || path.resolve('src/bticino-intercom-card.js')).href);

const CONFIG = {
  intercoms: [
    { name: 'Front', camera: 'camera.front' },
    { name: 'Gate', camera: 'camera.gate' },
  ],
  ignore_ssl_warning: true,
};

function makeHass({ pending = false } = {}) {
  const signed = [];
  const waiting = [];
  let n = 0;
  const hass = {
    language: 'en',
    user: { is_admin: false },
    states: {
      'camera.front': { state: 'idle', attributes: { entity_picture: '/api/camera_proxy/camera.front?token=a' } },
      'camera.gate': { state: 'idle', attributes: { entity_picture: '/api/camera_proxy/camera.gate?token=a' } },
    },
    entities: {},
    devices: {},
    signed,
    waiting,
    callWS: (message) => {
      if (message.type !== 'auth/sign_path') return Promise.resolve({});
      signed.push(message.path);
      const answer = { path: `${message.path}?authSig=${++n}` };
      if (!pending) return Promise.resolve(answer);
      return new Promise((resolve) => waiting.push(() => resolve(answer)));
    },
  };
  return hass;
}

// Home Assistant hands the card a new hass object on every state change.
const update = (card, hass, states = hass.states) => {
  hass.states = states;
  card.hass = { ...hass };
};

function makeCard(hass) {
  const card = document.createElement('bticino-intercom-card');
  card.setConfig(structuredClone(CONFIG));
  card.hass = hass;
  document.body.appendChild(card);
  return card;
}

const background = (card) => card.shadowRoot.getElementById('video-area').style.backgroundImage;
const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

afterEach(async () => {
  document.body.replaceChildren();
  await settle();
  images.length = 0;
});

test('the idle card signs the poster once, however many hass updates arrive', async () => {
  const hass = makeHass();
  const card = makeCard(hass);
  await settle();
  loadImage(images.at(-1));
  for (let i = 0; i < 50; i++) {
    update(card, hass, { ...hass.states, [`sensor.busy_${i}`]: { state: String(i), attributes: {} } });
    await settle();
  }
  assert.deepEqual(hass.signed, ['/api/camera_proxy/camera.front']);
  assert.equal(images.length, 1);
  assert.match(background(card), /camera_proxy\/camera\.front\?authSig=1/);
});

test('the background changes only once the new picture has loaded, and stays put if it fails', async () => {
  const hass = makeHass();
  const card = makeCard(hass);
  await settle();
  assert.equal(background(card), '', 'nothing is drawn before the picture is in');
  loadImage(images.at(-1));
  const first = background(card);
  assert.match(first, /authSig=1/);

  // the camera publishes a new frame: Home Assistant changes entity_picture
  const picture = (token) => ({
    ...hass.states,
    'camera.front': { state: 'idle', attributes: { entity_picture: `/api/camera_proxy/camera.front?token=${token}` } },
  });
  update(card, hass, picture('b'));
  await settle();
  assert.equal(hass.signed.length, 2);
  assert.equal(background(card), first, 'the old poster stays while the new one downloads');
  loadImage(images.at(-1));
  assert.match(background(card), /authSig=2/);

  update(card, hass, picture('c'));
  await settle();
  failImage(images.at(-1));
  assert.match(background(card), /authSig=2/, 'a picture that fails to load does not blank the poster');
});

test('a poster close to the end of its signature is signed again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const hass = makeHass();
  const card = makeCard(hass);
  await settle();
  loadImage(images.at(-1));

  t.mock.timers.tick(200_000);
  update(card, hass);
  await settle();
  assert.equal(hass.signed.length, 1, 'still well inside the 300 s signature');

  t.mock.timers.tick(50_000);
  update(card, hass);
  await settle();
  assert.equal(hass.signed.length, 2);
});

test('the poster is left alone while a call connects or is live', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const hass = makeHass();
  const card = makeCard(hass);
  await settle();
  loadImage(images.at(-1));
  const shown = background(card);

  // what _startCall sets before it dials
  card._playing = true;
  card._loadPosterBackground();
  t.mock.timers.tick(600_000);
  update(card, hass, {
    ...hass.states,
    'camera.front': { state: 'streaming', attributes: { entity_picture: '/api/camera_proxy/camera.front?token=z' } },
  });
  await settle();
  assert.equal(hass.signed.length, 1);
  assert.equal(background(card), shown);
});

test('only one signing request is in flight at a time', async () => {
  const hass = makeHass({ pending: true });
  const card = makeCard(hass);
  for (let i = 0; i < 20; i++) {
    update(card, hass, {
      ...hass.states,
      'camera.front': { state: 'idle', attributes: { entity_picture: `/api/camera_proxy/camera.front?token=${i}` } },
    });
    await settle();
  }
  assert.equal(hass.signed.length, 1);
  hass.waiting.shift()();
  await settle();
  assert.equal(hass.signed.length, 1, 'still downloading the first picture');
  loadImage(images.at(-1));
  await settle();
  // the picture changed while the first one loaded, so one more follows it
  assert.equal(hass.signed.length, 2);
  assert.match(background(card), /authSig=1/);
});

test('hanging up keeps the poster up and fetches a newer one behind it', async () => {
  const hass = makeHass();
  const card = makeCard(hass);
  await settle();
  loadImage(images.at(-1));
  const before = background(card);

  card._playing = true;
  card._hangUp();
  assert.equal(background(card), before, 'no empty frame between the call and the new poster');
  await settle();
  assert.equal(hass.signed.length, 2);
  loadImage(images.at(-1));
  assert.match(background(card), /authSig=2/);
});

test('switching to another intercom shows that camera, and switching back reuses the first poster', async () => {
  const hass = makeHass();
  const card = makeCard(hass);
  await settle();
  loadImage(images.at(-1));

  card.shadowRoot.querySelector('[data-tab-idx="1"]').click();
  await settle();
  assert.equal(hass.signed.at(-1), '/api/camera_proxy/camera.gate');
  loadImage(images.at(-1));
  assert.match(background(card), /camera\.gate/);

  card.shadowRoot.querySelector('[data-tab-idx="0"]').click();
  await settle();
  assert.equal(hass.signed.length, 2);
  assert.match(background(card), /camera\.front\?authSig=1/, 'drawn at once, without waiting for a download');
});
