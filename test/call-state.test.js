// The 100X card publishes where the call is on its host element, as it does
// the layout, so a page around it can tell a call in progress from an idle
// card without reaching into the shadow root. The View Assist intercom view
// keeps the screen until the call is over and then gives it back.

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
// the card registers itself once Home Assistant's own element exists
window.customElements.define('home-assistant', class extends window.HTMLElement {});

const cardFile = process.env.CARD_FILE || path.resolve('src/bticino-100x-card.js');
await import(pathToFileURL(cardFile).href);

const { BticinoCallSession } = await import(pathToFileURL(path.resolve('src/shared/webrtc.js')).href);

const DEVICE = 'bridge-device';

function hassWith(doorbell, session = 'ring-1') {
  const entity = (entity_id) => ({ entity_id, platform: 'bticino_intercom', device_id: DEVICE });
  return {
    language: 'en',
    entities: {
      'camera.gate': entity('camera.gate'),
      'binary_sensor.gate_call': entity('binary_sensor.gate_call'),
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
        state: doorbell,
        last_changed: '2026-12-23T12:00:00Z',
        attributes: {
          device_class: 'sound',
          module_id: 'gate',
          friendly_name: 'Gate',
          ringing: { session_id: session },
        },
      },
    },
    callWS: async () => ({ events: [] }),
    callService: async () => {},
  };
}

function makeCard() {
  const card = document.createElement('bticino-100x-card');
  // no WebRTC here: what is checked is the state the card publishes
  card._startStream = (entityId, mode) => {
    card._stream = { entityId, mode };
  };
  document.body.appendChild(card);
  card.setConfig({ type: 'custom:bticino-100x-card', device_id: DEVICE });
  return card;
}

test('the host element says whether a call rings, is up or is over', (t) => {
  const card = makeCard();
  // detaching stops the card's minute tick, which would keep the test alive
  t.after(() => card.remove());
  card.hass = hassWith('off');
  assert.equal(card.dataset.call, 'idle');

  card.hass = hassWith('on');
  assert.equal(card.dataset.call, 'ringing');

  card._toggleStream('camera.gate', 'video');
  card._sync();
  assert.equal(card.dataset.call, 'talking');

  card._stream = null;
  card.hass = hassWith('off');
  assert.equal(card.dataset.call, 'idle');
});

test('a same-entrance ring during live view remains answerable and replaces the preview on Answer', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  const starts = [];
  card._startStream = (entityId, mode) => {
    starts.push({ entityId, mode });
    card._stream = { entityId, mode };
    card._sync();
  };
  card.hass = hassWith('off');
  const liveButton = card._buttonNodes.live.node;
  liveButton.click();
  assert.equal(card.dataset.call, 'talking');
  assert.equal(liveButton.title, 'Hang up');
  const preview = card._stream;

  card.hass = hassWith('on');
  assert.equal(card.dataset.call, 'ringing');
  assert.equal(card._stream, preview);
  assert.equal(starts.length, 1);
  assert.equal(card._buttonNodes.live.node.title, 'Answer');
  card._buttonNodes.live.node.click();
  assert.deepEqual(starts, [
    { entityId: 'camera.gate', mode: 'video' },
    { entityId: 'camera.gate', mode: 'video' },
  ]);
  assert.notEqual(card._stream, preview);
  assert.equal(card.dataset.call, 'talking');
  assert.equal(card._buttonNodes.live.node.title, 'Hang up');
  card.hass = hassWith('on');
  assert.equal(card.dataset.call, 'talking');

  // A replacement session may arrive while the same sensor is still on.
  card.hass = hassWith('on', 'ring-2');
  assert.equal(card.dataset.call, 'ringing');
  assert.equal(card._buttonNodes.live.node.title, 'Answer');
  card._buttonNodes.live.node.click();
  assert.equal(starts.length, 3);
  assert.equal(card._answeredRing.session, 'ring-2');
  card.hass = hassWith('off');
  card._buttonNodes.live.node.click();
  assert.equal(card.dataset.call, 'idle');
});

test('the card goes back to rest when its call is over, and says why', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  delete card._startStream;
  t.mock.method(BticinoCallSession.prototype, 'start', () => {});
  const notices = [];
  card.addEventListener('hass-notification', (event) => notices.push(event.detail.message));
  card.hass = hassWith('off');
  card._buttonNodes.live.node.click();
  const session = card._session;
  assert.equal(card.dataset.call, 'talking');

  card.hass = hassWith('on');
  assert.equal(session.canReconnect(), false, 'coming back now would answer the ring');
  card.hass = hassWith('off');
  assert.equal(session.canReconnect(), true);

  session.onEnded('video_elsewhere');
  assert.equal(card.dataset.call, 'idle');
  assert.equal(card._root.stream.hidden, true);
  assert.deepEqual(notices, ['The video was opened on another screen']);
  session.onEnded('call_over');
  assert.equal(notices.length, 1, 'a call already closed has nothing more to say');
});

test('a reject names the ring on screen', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  card.hass = hassWith('on');
  const calls = [];
  card._call = (...args) => calls.push(args);
  card._reject();
  assert.deepEqual(calls, [['bticino_intercom', 'reject_call', { session_id: 'ring-1' }]]);
});

test('Call Home lets a second tap on Reject go by', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const card = makeCard();
  t.after(() => card.remove());
  const withCallHome = (doorbell) => {
    const hass = hassWith(doorbell);
    hass.entities['camera.home'] = { entity_id: 'camera.home', platform: 'bticino_intercom', device_id: DEVICE };
    hass.states['camera.home'] = {
      entity_id: 'camera.home',
      state: 'idle',
      attributes: { supported_features: 2, icon: 'mdi:phone-classic', friendly_name: 'Call Home' },
    };
    return hass;
  };
  const callHome = () => card._buttonNodes['call-home'].node;
  card.hass = withCallHome('off');
  assert.equal(callHome().disabled, false);

  card.hass = withCallHome('on');
  assert.ok(card._buttonNodes.reject);
  assert.equal(card._buttonNodes['call-home'], undefined);

  card.hass = withCallHome('off'); // it now sits where Reject was
  assert.equal(callHome().disabled, true);
  t.mock.timers.tick(3000);
  assert.equal(callHome().disabled, false);

  callHome().click();
  card._sync();
  assert.equal(callHome().title, 'Hang up');
  assert.equal(callHome().disabled, false, 'the button that ends a call is never held');
});

test('a new ring at another entrance updates the existing Answer button target', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  const hass = hassWith('off');
  hass.entities['camera.front'] = { ...hass.entities['camera.gate'], entity_id: 'camera.front' };
  hass.entities['binary_sensor.front_call'] = {
    ...hass.entities['binary_sensor.gate_call'],
    entity_id: 'binary_sensor.front_call',
  };
  hass.states['camera.front'] = {
    ...hass.states['camera.gate'],
    entity_id: 'camera.front',
    attributes: { ...hass.states['camera.gate'].attributes, module_id: 'front' },
  };
  hass.states['binary_sensor.front_call'] = {
    ...hass.states['binary_sensor.gate_call'],
    entity_id: 'binary_sensor.front_call',
    attributes: { ...hass.states['binary_sensor.gate_call'].attributes, module_id: 'front' },
    state: 'off',
  };
  const starts = [];
  card._startStream = (entityId, mode) => {
    starts.push(entityId);
    card._stream = { entityId, mode };
    card._sync();
  };
  card.hass = hass;
  card._buttonNodes.live.node.click();
  assert.equal(starts[0], 'camera.gate');
  const next = {
    ...hass,
    states: { ...hass.states, 'binary_sensor.front_call': { ...hass.states['binary_sensor.front_call'], state: 'on' } },
  };
  card.hass = next;
  assert.equal(card.dataset.call, 'ringing');
  assert.equal(card._buttonNodes.live.node.title, 'Answer');
  card._buttonNodes.live.node.click();
  assert.deepEqual(starts, ['camera.gate', 'camera.front']);
  assert.equal(card.dataset.call, 'talking');
});

test('the live button still opens the snapshot if no streaming camera exists', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  const hass = hassWith('on');
  hass.states['camera.gate'].attributes.supported_features = 0;
  card.hass = hass;
  const opened = [];
  card.addEventListener('hass-more-info', (event) => opened.push(event.detail.entityId));
  card._buttonNodes.live.node.click();
  assert.deepEqual(opened, ['camera.gate']);
  assert.equal(card._stream, null);
});

test('a notification answer link replaces an existing preview of the ringing entrance', async (t) => {
  const card = makeCard();
  t.after(() => {
    card.remove();
    window.history.replaceState(null, '', '/');
  });
  let starts = 0;
  card._startStream = (entityId, mode) => {
    starts++;
    card._stream = { entityId, mode };
    card._sync();
  };
  card.hass = hassWith('off');
  card._buttonNodes.live.node.click();
  assert.equal(starts, 1);
  window.history.replaceState(null, '', '/?answer=camera.gate');
  card.hass = hassWith('on');
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(starts, 2);
  assert.equal(card._answeredRing.session, 'ring-1');
  assert.equal(card._autoAnswered, true);
  assert.equal(card.dataset.call, 'talking');
});

for (const mode of ['video', 'audio']) {
  test(`the 100X card plays call audio in ${mode} mode without video frames`, (t) => {
    const card = makeCard();
    t.after(() => card.remove());
    card.hass = hassWith('off');
    const { audio, video, soundButton } = card._root;
    const sound = { kind: 'audio' };
    const picture = { kind: 'video', muted: true };
    const stream = new MediaStream(mode === 'video' ? [picture, sound] : [sound]);
    let playRequests = 0;
    audio.play = async () => playRequests++;
    card._toggleStream('camera.gate', mode);
    card._session = { stream, state: 'live', stop() {} };
    card._syncStream();

    assert.equal(video.hidden, mode === 'audio');
    assert.equal(video.readyState, 0);
    assert.equal(video.muted, true);
    assert.deepEqual(audio.srcObject.getAudioTracks(), [sound]);
    assert.deepEqual(audio.srcObject.getVideoTracks(), []);
    card._syncStream();
    assert.equal(playRequests, 1, 'a state update must not restart audio');

    soundButton.click();
    assert.equal(audio.muted, true);
    soundButton.click();
    assert.equal(audio.muted, false);
    assert.equal(playRequests, 2);

    card._session.state = 'error';
    card._syncStream();
    assert.equal(audio.srcObject, null);
    card._session.state = 'live';
    card._syncStream();
    card._stopStream();
    assert.equal(audio.srcObject, null);
    assert.equal(video.srcObject, null);
  });
}
test('auto-answer handles one card per link, survives a throwing replaceState, and repeats on later links', async (t) => {
  const started = [];
  const makeAutoCard = () => {
    const card = document.createElement('bticino-100x-card');
    card._startStream = (entityId, mode) => {
      started.push({ card, entityId, mode });
      card._stream = { entityId, mode };
    };
    document.body.appendChild(card);
    card.setConfig({ type: 'custom:bticino-100x-card', device_id: DEVICE, auto_answer: true });
    t.after(() => card.remove());
    return card;
  };

  // First notification: two cards on the page, replaceState works -> only one answers.
  window.history.replaceState(null, '', '/?answer=camera.gate');
  const card1 = makeAutoCard();
  const card2 = makeAutoCard();
  card1.hass = hassWith('on');
  card2.hass = hassWith('on');
  await new Promise((r) => setTimeout(r, 350));

  assert.equal(started.length, 1);
  assert.equal(started[0].card, card1);
  assert.equal(card1._answeredRing.session, 'ring-1');
  assert.equal(window.location.search, '');

  // Hang up and receive a second notification in the same session -> answers again.
  card1._stopStream();
  window.history.replaceState(null, '', '/?answer=camera.gate');
  card1.hass = hassWith('on');
  await new Promise((r) => setTimeout(r, 350));
  assert.equal(started.length, 2);

  // If replaceState throws, the URL-keyed guard prevents both card2 and post-hangup re-renders from looping.
  card1._stopStream();
  window.history.replaceState(null, '', '/?answer=camera.gate');
  const origReplace = window.history.replaceState.bind(window.history);
  window.history.replaceState = () => {
    throw new Error('blocked');
  };
  t.after(() => {
    window.history.replaceState = origReplace;
    origReplace(null, '', '/');
  });

  card1.hass = hassWith('on');
  card2.hass = hassWith('on');
  await new Promise((r) => setTimeout(r, 350));
  assert.equal(started.length, 3);

  card1._stopStream();
  card1.hass = hassWith('off');
  await new Promise((r) => setTimeout(r, 350));
  assert.equal(started.length, 3);
});

// A play() of the call audio that the browser aborts, because a reconnect put
// a new stream in the player, is not a refused autoplay: the sound stays on and no pill shows.
async function playRejectedWith(t, errorName) {
  const card = makeCard();
  t.after(() => card.remove());
  card.hass = hassWith('on');
  const track = { kind: 'audio' };
  card._stream = { entityId: 'camera.gate', mode: 'video' };
  card._session = { stream: new MediaStream([track]), stop: () => {}, reacquireMic: () => {} };
  card._soundOn = true;
  const { audio } = card._root;
  let calls = 0;
  audio.play = () => {
    calls += 1;
    if (calls > 1) return Promise.resolve();
    const err = new Error(errorName);
    err.name = errorName;
    return Promise.reject(err);
  };
  card._syncStream();
  await new Promise((r) => setTimeout(r, 0));
  return card;
}

test('an aborted play() keeps the sound on', async (t) => {
  const card = await playRejectedWith(t, 'AbortError');
  assert.ok(!card._autoplayBlocked);
  assert.equal(card._soundOn, true);
});

test('a refused autoplay mutes the player and offers the pill', async (t) => {
  const card = await playRejectedWith(t, 'NotAllowedError');
  assert.equal(card._autoplayBlocked, true);
  assert.equal(card._soundOn, false);
  assert.equal(card._root.audio.muted, true);

  // the tap is the gesture the browser waits for, so it starts the sound
  card._unlockMedia();
  assert.equal(card._root.audio.muted, false);
  assert.equal(card._autoplayBlocked, false);
});

test('an extra button that was never used can be pressed', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  card.setConfig({ ...card._config, actions: [{ entity: 'button.open_entrance' }] });
  const hass = hassWith('off');
  const withButton = (state) => ({
    ...hass,
    states: { ...hass.states, 'button.open_entrance': { entity_id: 'button.open_entrance', state, attributes: {} } },
  });
  for (const [state, disabled] of [
    ['unknown', false],
    ['unavailable', true],
  ]) {
    card.hass = withButton(state);
    assert.equal(card._extraActions()[0].disabled, disabled, state);
  }
});

test('the card can be told to keep a call when the phone shows another app', (t) => {
  t.mock.method(BticinoCallSession.prototype, 'start', () => {});
  const card = makeCard();
  t.after(() => card.remove());
  delete card._startStream;
  card.hass = hassWith('off');
  for (const [config, expected] of [
    [{}, true],
    [{ hang_up_in_background: false }, false],
  ]) {
    card.setConfig({ type: 'custom:bticino-100x-card', device_id: DEVICE, ...config });
    card._startStream('camera.gate', 'video');
    assert.equal(card._session.hangUpInBackground, expected);
  }
});

// The lock always opens its own door, so with a second entrance that has no
// lock "Open" would open the gate while somebody waits at the inner door.
function hassWithDoors(doorbell, entranceButton, extra = {}) {
  const hass = hassWith(doorbell);
  const entity = (entity_id) => ({ entity_id, platform: 'bticino_intercom', device_id: DEVICE });
  const calls = [];
  Object.assign(hass.entities, { 'lock.gate': entity('lock.gate') }, extra.entities);
  Object.assign(
    hass.states,
    { 'lock.gate': { entity_id: 'lock.gate', state: 'locked', attributes: { friendly_name: 'Gate lock' } } },
    extra.states,
  );
  if (entranceButton) {
    hass.entities['button.open_entrance'] = entity('button.open_entrance');
    hass.states['button.open_entrance'] = {
      entity_id: 'button.open_entrance',
      state: entranceButton,
      attributes: { friendly_name: 'Open calling entrance' },
    };
  }
  hass.callService = async (domain, service, data) => {
    calls.push([domain, service, data.entity_id]);
    if (extra.fails) throw new Error('the bridge is offline');
  };
  hass.calls = calls;
  return hass;
}

const LOCK_CALL = ['lock', 'unlock', 'lock.gate'];
const ENTRANCE_CALL = ['button', 'press', 'button.open_entrance'];

test('Open opens the entrance that calls, and the door of the lock at rest', (t) => {
  for (const [doorbell, entranceButton, expected, why] of [
    ['on', '2026-12-27T10:00:00Z', ENTRANCE_CALL, 'an entrance rings'],
    ['on', 'unknown', ENTRANCE_CALL, 'the button was never used'],
    ['off', 'unavailable', LOCK_CALL, 'nobody calls'],
    ['on', 'unavailable', LOCK_CALL, 'two entrances call, and the bridge cannot tell them apart'],
    ['on', null, LOCK_CALL, 'an integration older than the button'],
  ]) {
    const card = makeCard();
    t.after(() => card.remove());
    const hass = hassWithDoors(doorbell, entranceButton);
    card.hass = hass;
    card._buttonNodes['lock-lock.gate'].node.click();
    assert.deepEqual(hass.calls, [expected], why);
  }
});

test('the key on the drawing opens the same door as the button', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  card.setConfig({ ...card._config, layout: 'device' });
  const hass = hassWithDoors('on', 'unknown');
  card.hass = hass;
  const key = card.shadowRoot.querySelector('.bt-lock');
  key.dispatchEvent(new window.Event('click'));
  assert.deepEqual(hass.calls, [ENTRANCE_CALL]);
});

test('a door that is chosen by name stays that door', (t) => {
  const second = { entity_id: 'lock.garage', platform: 'bticino_intercom', device_id: DEVICE };
  const office = { entity_id: 'lock.office', platform: 'bticino_intercom', device_id: 'another-bridge' };
  const helper = { entity_id: 'lock.helper', platform: 'template', device_id: DEVICE };
  const state = (entity_id) => ({
    [entity_id]: { entity_id, state: 'locked', attributes: { friendly_name: entity_id } },
  });
  for (const [config, extra, expected, why] of [
    [
      {},
      { entities: { 'lock.garage': second }, states: state('lock.garage') },
      'lock.garage',
      'two locks, each with its name',
    ],
    [{ lock_entity: 'lock.other' }, { states: state('lock.other') }, 'lock.other', 'a lock of another integration'],
    [
      { lock_entity: 'lock.office' },
      { entities: { 'lock.office': office }, states: state('lock.office') },
      'lock.office',
      'the lock of another intercom',
    ],
    [
      { lock_entity: 'lock.helper' },
      { entities: { 'lock.helper': helper }, states: state('lock.helper') },
      'lock.helper',
      'a lock that another integration put on the same device',
    ],
    [
      { lock_entity: 'lock.garage' },
      { entities: { 'lock.garage': second }, states: state('lock.garage') },
      'lock.garage',
      'one lock picked by hand on an intercom with two locks (text)',
    ],
    [
      { lock_entity: ['lock.garage'] },
      { entities: { 'lock.garage': second }, states: state('lock.garage') },
      'lock.garage',
      'one lock picked by hand on an intercom with two locks (list)',
    ],
  ]) {
    const card = makeCard();
    t.after(() => card.remove());
    card.setConfig({ ...card._config, ...config });
    const hass = hassWithDoors('on', 'unknown', extra);
    card.hass = hass;
    card._buttonNodes[`lock-${expected}`].node.click();
    assert.deepEqual(hass.calls, [['lock', 'unlock', expected]], why);
  }
});

test('Open says whether the calling entrance opened', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const fails of [false, true]) {
    const card = makeCard();
    t.after(() => card.remove());
    const notices = [];
    card.addEventListener('hass-notification', (event) => notices.push(event.detail.message));
    const hass = hassWithDoors('on', 'unknown', { fails });
    card.hass = hass;
    const button = card._buttonNodes['lock-lock.gate'].node;
    button.click();
    assert.equal(button.title, 'Opening');
    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
    assert.equal(button.title, 'Open');
    assert.equal(button.classList.contains('success'), !fails);
    assert.deepEqual(notices, fails ? ['the bridge is offline'] : []);
    assert.deepEqual(hass.calls, [ENTRANCE_CALL], 'a failure must not open the gate instead');
    t.mock.timers.tick(5000);
    assert.equal(button.classList.contains('success'), false);
  }
});

test('Open still opens the calling entrance when the lock module is unavailable', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  const hass = hassWithDoors('on', 'unknown', {
    states: {
      'lock.gate': { entity_id: 'lock.gate', state: 'unavailable', attributes: { friendly_name: 'Gate lock' } },
    },
  });
  card.hass = hass;
  const button = card._buttonNodes['lock-lock.gate'].node;
  assert.equal(button.disabled, false);
  button.click();
  assert.deepEqual(hass.calls, [ENTRANCE_CALL]);
});

test('Open does not press a calling-entrance button when neither entity carries a device_id', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  card.setConfig({ type: 'custom:bticino-100x-card' });
  const hass = hassWithDoors('on', 'unknown');
  hass.entities['lock.gate'] = { entity_id: 'lock.gate', platform: 'bticino_intercom' };
  hass.entities['button.open_entrance'] = { entity_id: 'button.open_entrance', platform: 'bticino_intercom' };
  card.hass = hass;
  card._buttonNodes['lock-lock.gate'].node.click();
  assert.deepEqual(hass.calls, [LOCK_CALL]);
});

test('a failed answer while the bell still rings brings Answer and Reject back', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  delete card._startStream;
  t.mock.method(BticinoCallSession.prototype, 'start', () => {});
  const notices = [];
  card.addEventListener('hass-notification', (event) => notices.push(event.detail.message));

  card.hass = hassWith('on');
  assert.equal(card.dataset.call, 'ringing');
  assert.equal(card._buttonNodes.live.node.title, 'Answer');
  assert.equal(card._buttonNodes.reject.node.title, 'Reject');

  card._buttonNodes.live.node.click();
  assert.equal(card.dataset.call, 'talking');
  assert.equal(card._buttonNodes.live.node.title, 'Hang up');
  assert.equal(card._buttonNodes.reject, undefined);

  card._session._fail('Cannot map bundled ICE to separate transports');
  assert.deepEqual(notices, ['Call failed - Cannot map bundled ICE to separate transports']);
  assert.equal(card._stream, null);
  assert.equal(card._root.stream.hidden, true);
  assert.equal(card.dataset.call, 'ringing');
  assert.equal(card._buttonNodes.live.node.title, 'Answer');
  assert.equal(card._buttonNodes.reject.node.title, 'Reject');

  // A later state update while the same ring goes on keeps Answer and Reject up,
  // and once the ring ends the card goes straight to idle because the stream is gone.
  card.hass = hassWith('on');
  assert.equal(card.dataset.call, 'ringing');
  assert.equal(card._buttonNodes.live.node.title, 'Answer');
  assert.equal(card._buttonNodes.reject.node.title, 'Reject');

  card.hass = hassWith('off');
  assert.equal(card.dataset.call, 'idle');
  assert.equal(card._buttonNodes.live.node.title, 'Live');
});

test('a failed live view at rest keeps its error overlay and Hang up, and clears if a ring arrives', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  delete card._startStream;
  t.mock.method(BticinoCallSession.prototype, 'start', () => {});
  const notices = [];
  card.addEventListener('hass-notification', (event) => notices.push(event.detail.message));

  card.hass = hassWith('off');
  card._buttonNodes.live.node.click();
  assert.equal(card.dataset.call, 'talking');
  assert.equal(card._buttonNodes.live.node.title, 'Hang up');

  card._session._fail('Max number of peers reached');
  assert.deepEqual(notices, []);
  assert.equal(card._root.stream.hidden, false);
  assert.equal(card._root.overlay.hidden, false);
  assert.equal(card._root.overlayText.textContent, 'Call failed - Max number of peers reached');
  assert.equal(card._buttonNodes.live.node.title, 'Hang up');

  // If a ring arrives while the old error overlay is still up, the ring takes over.
  card.hass = hassWith('on');
  assert.equal(card._root.stream.hidden, true);
  assert.equal(card.dataset.call, 'ringing');
  assert.equal(card._buttonNodes.live.node.title, 'Answer');
  assert.equal(card._buttonNodes.reject.node.title, 'Reject');
});

test('if the ring ends right before an answer error arrives, the card keeps the error overlay', (t) => {
  const card = makeCard();
  t.after(() => card.remove());
  delete card._startStream;
  t.mock.method(BticinoCallSession.prototype, 'start', () => {});
  const notices = [];
  card.addEventListener('hass-notification', (event) => notices.push(event.detail.message));

  card.hass = hassWith('on');
  card._buttonNodes.live.node.click();
  card.hass = hassWith('off');
  card._session._fail('Cannot map bundled ICE to separate transports');

  assert.deepEqual(notices, []);
  assert.equal(card._root.stream.hidden, false);
  assert.equal(card._root.overlay.hidden, false);
  assert.equal(card._root.overlayText.textContent, 'Call failed - Cannot map bundled ICE to separate transports');
  assert.equal(card._buttonNodes.live.node.title, 'Hang up');
});
