// The call both cards share, driven against stand-ins for the browser and for
// Home Assistant's connection, so the contract with the server is pinned:
// where the offer goes, when the device's peer slot is handed back, what the
// integration is told, and that hanging up at an awkward moment leaves no
// microphone open.

import test from 'node:test';
import assert from 'node:assert/strict';

class FakeTrack {
  constructor(kind) {
    this.kind = kind;
    this.stopped = false;
  }
  stop() {
    this.stopped = true;
  }
}

class FakeStream {
  constructor(tracks = []) {
    this.tracks = tracks;
  }
  addTrack(track) {
    this.tracks.push(track);
  }
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks.filter((track) => track.kind === 'audio');
  }
  getVideoTracks() {
    return this.tracks.filter((track) => track.kind === 'video');
  }
}

let browserOffer = 'v=0 offer';
const peers = [];
class FakePeerConnection {
  constructor(config) {
    this.config = config;
    this.senders = [];
    this.connectionState = 'new';
    this.closed = false;
    peers.push(this);
  }
  addTransceiver(trackOrKind) {
    if (typeof trackOrKind === 'string') return;
    const sender = {
      track: trackOrKind,
      replaceTrack: async (track) => {
        sender.track = track;
      },
    };
    this.senders.push(sender);
  }
  getSenders() {
    return this.senders;
  }
  async createOffer() {
    return { type: 'offer', sdp: browserOffer };
  }
  async setLocalDescription(description) {
    if (this.refusesChanges && description.sdp !== browserOffer) throw new Error('SDP is modified');
    this.localDescription = description;
  }
  async setRemoteDescription(description) {
    if (this.remoteDescription) throw new Error('Called in wrong state: stable');
    this.remoteDescription = description;
  }
  async addIceCandidate() {}
  close() {
    this.closed = true;
  }
  becomes(state) {
    this.connectionState = state;
    this.onconnectionstatechange?.();
  }
}

/** A promise the test resolves by hand, for replies that take their time. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

let microphone = () => Promise.resolve(new FakeStream([new FakeTrack('audio')]));

globalThis.MediaStream = FakeStream;
globalThis.RTCPeerConnection = FakePeerConnection;
globalThis.AudioContext = class {
  state = 'running';
  createOscillator() {
    return { frequency: { value: 1 }, connect() {}, start() {}, stop() {} };
  }
  createMediaStreamDestination() {
    return { stream: new FakeStream([new FakeTrack('audio')]) };
  }
  resume() {
    return Promise.resolve();
  }
  close() {}
};
globalThis.WebSocket = class {
  constructor() {
    throw new Error('the call opened a socket of its own');
  }
};
globalThis.window = { isSecureContext: true };
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { userAgent: 'Chrome/130', mediaDevices: { getUserMedia: () => microphone() } },
});

const { BticinoCallSession, CALL_STATE } = await import('../src/shared/webrtc.js');

function fakeHass({ connected = () => Promise.reject({ code: 'unknown_command', message: 'Unknown command.' }) } = {}) {
  const hass = {
    subscriptions: [],
    sent: [],
    nextSubscription: null,
    connection: {
      subscribeMessage(callback, message, options) {
        const subscription = { callback, message, options, unsubscribed: false };
        hass.subscriptions.push(subscription);
        const unsubscribe = () => {
          subscription.unsubscribed = true;
          return Promise.resolve();
        };
        if (hass.nextSubscription) {
          const pending = hass.nextSubscription;
          hass.nextSubscription = null;
          return pending.promise.then(() => unsubscribe);
        }
        return Promise.resolve(unsubscribe);
      },
    },
    callWS(message) {
      hass.sent.push(message);
      if (message.type === 'camera/webrtc/get_client_config') return Promise.resolve({ configuration: {} });
      if (message.type === 'bticino_intercom/webrtc_connected') return connected(message);
      return Promise.resolve(null);
    },
  };
  return hass;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
async function until(condition) {
  for (let i = 0; i < 50 && !condition(); i += 1) await settle();
  assert.ok(condition(), 'the call never got there');
}

/** The server's side of a handshake, from the offer to the answer. */
async function answer(hass, sessionId) {
  await until(() => hass.subscriptions.some((item) => !item.answered));
  const subscription = hass.subscriptions.find((item) => !item.answered);
  subscription.answered = true;
  subscription.callback({ type: 'session', session_id: sessionId });
  subscription.callback({ type: 'answer', answer: 'v=0 answer' });
  await settle();
  return subscription;
}

const reports = (hass) => hass.sent.filter((message) => message.type === 'bticino_intercom/webrtc_connected');
const newCall = (hass, options = {}) =>
  new BticinoCallSession(hass, { entityId: 'camera.front_door', wantsVideo: true, ...options });

test('the offer goes out on the connection the page already has, never resubscribed', async () => {
  const hass = fakeHass();
  const call = newCall(hass);
  call.start();

  await until(() => hass.subscriptions.length === 1);
  const [subscription] = hass.subscriptions;
  assert.deepEqual(subscription.message, {
    type: 'camera/webrtc/offer',
    entity_id: 'camera.front_door',
    offer: 'v=0 offer',
  });
  assert.deepEqual(subscription.options, { resubscribe: false });
  call.stop();
});

// Chrome 159, cut down to the lines that name a payload number.
const CHROME_OFFER = [
  'v=0',
  'a=group:BUNDLE 0 1',
  'm=audio 9 UDP/TLS/RTP/SAVPF 111 63',
  'a=rtpmap:111 opus/48000/2',
  'a=rtpmap:63 red/48000/2',
  'a=fmtp:63 111/111',
  'm=video 9 UDP/TLS/RTP/SAVPF 96 97 104 107 108 109',
  'a=rtpmap:96 VP8/90000',
  'a=rtcp-fb:96 nack pli',
  'a=rtpmap:97 rtx/90000',
  'a=fmtp:97 apt=96',
  'a=rtpmap:104 H264/90000',
  'a=fmtp:104 level-asymmetry-allowed=1;packetization-mode=0;profile-level-id=42001f',
  'a=rtpmap:107 rtx/90000',
  'a=fmtp:107 apt=104',
  'a=rtpmap:108 H264/90000',
  'a=rtcp-fb:108 nack pli',
  'a=fmtp:108 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
  'a=rtpmap:109 rtx/90000',
  'a=fmtp:109 apt=108',
  '',
].join('\r\n');

// In a ring the device sends H264 as 96 whatever the answer says, and Chrome
// reads 96 as VP8: the visitor was heard and never seen.
test('the offer calls H264 by the number the device sends it with', async (t) => {
  browserOffer = CHROME_OFFER;
  t.after(() => (browserOffer = 'v=0 offer'));
  const hass = fakeHass();
  const call = newCall(hass);
  call.start();
  await until(() => hass.subscriptions.length === 1);

  const offer = hass.subscriptions[0].message.offer;
  assert.deepEqual(offer.split('\r\n'), [
    'v=0',
    'a=group:BUNDLE 0 1',
    'm=audio 9 UDP/TLS/RTP/SAVPF 111 63',
    'a=rtpmap:111 opus/48000/2',
    'a=rtpmap:63 red/48000/2',
    'a=fmtp:63 111/111',
    'm=video 9 UDP/TLS/RTP/SAVPF 108 97 104 107 96 109',
    'a=rtpmap:108 VP8/90000',
    'a=rtcp-fb:108 nack pli',
    'a=rtpmap:97 rtx/90000',
    'a=fmtp:97 apt=108',
    'a=rtpmap:104 H264/90000',
    'a=fmtp:104 level-asymmetry-allowed=1;packetization-mode=0;profile-level-id=42001f',
    'a=rtpmap:107 rtx/90000',
    'a=fmtp:107 apt=104',
    'a=rtpmap:96 H264/90000',
    'a=rtcp-fb:96 nack pli',
    'a=fmtp:96 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
    'a=rtpmap:109 rtx/90000',
    'a=fmtp:109 apt=96',
    '',
  ]);
  assert.equal(peers.at(-1).localDescription.sdp, offer, 'the browser itself expects the same numbers');
  call.stop();
});

test('a browser that takes no changes to its offer still gets the live view', async (t) => {
  browserOffer = CHROME_OFFER;
  FakePeerConnection.prototype.refusesChanges = true;
  t.after(() => {
    browserOffer = 'v=0 offer';
    delete FakePeerConnection.prototype.refusesChanges;
  });
  const hass = fakeHass();
  const call = newCall(hass);
  call.start();
  await until(() => hass.subscriptions.length === 1);

  assert.equal(hass.subscriptions[0].message.offer, CHROME_OFFER);
  call.stop();
});

test('every connection is reported with its own session, reconnects included', async () => {
  const hass = fakeHass({ connected: () => Promise.resolve(null) });
  const call = newCall(hass);
  call.start();

  const first = await answer(hass, 'session-1');
  peers.at(-1).becomes('connected');
  assert.equal(call.state, CALL_STATE.LIVE);

  // what a dropped connection does once its reconnect delay is over
  call._reconnects = 1;
  call._connect();
  const second = await answer(hass, 'session-2');
  peers.at(-1).becomes('connected');

  assert.deepEqual(
    reports(hass).map((message) => [message.entity_id, message.session_id]),
    [
      ['camera.front_door', 'session-1'],
      ['camera.front_door', 'session-2'],
    ],
  );
  assert.equal(first.unsubscribed, true, 'the session left behind still holds a peer slot');
  assert.equal(second.unsubscribed, false);
  call.stop();
});

test('media readiness waits for outgoing audio RTP', async () => {
  const hass = fakeHass();
  const call = newCall(hass);
  try {
    const started = call.start();
    await answer(hass, 'session-1');
    await started;
    const peer = peers.at(-1);
    let packetsSent = 0;
    peer.getStats = async () =>
      new Map([
        ['video', { type: 'outbound-rtp', kind: 'video', packetsSent: 10 }],
        ['audio', { type: 'outbound-rtp', mediaType: 'audio', packetsSent }],
      ]);
    peer.becomes('connected');
    await settle();
    assert.equal(call.state, CALL_STATE.LIVE);
    assert.equal(reports(hass).length, 0);

    packetsSent = 1;
    await new Promise((resolve) => setTimeout(resolve, 100));
    await until(() => reports(hass).length === 1);
    assert.equal(reports(hass)[0].session_id, 'session-1');
  } finally {
    call.stop();
  }
});

test('media readiness falls back when RTP statistics fail, stall or show no audio', async (t) => {
  const statsReaders = {
    fail: async () => {
      throw new Error('stats unavailable');
    },
    stall: () => new Promise(() => {}),
    empty: async () => new Map(),
  };
  for (const [name, getStats] of Object.entries(statsReaders)) {
    await t.test(name, async () => {
      const hass = fakeHass();
      const call = newCall(hass);
      try {
        const started = call.start();
        await answer(hass, 'session-1');
        await started;
        const peer = peers.at(-1);
        peer.getStats = getStats;
        peer.becomes('connected');
        if (name !== 'fail') await new Promise((resolve) => setTimeout(resolve, 1250));
        await until(() => reports(hass).length === 1);
        assert.equal(call.state, CALL_STATE.LIVE);
      } finally {
        call.stop();
      }
    });
  }
});

test('a replaced connection cannot report readiness when its pending statistics arrive', async () => {
  const hass = fakeHass();
  const call = newCall(hass);
  const pending = deferred();
  try {
    const started = call.start();
    await answer(hass, 'session-1');
    await started;
    const oldPeer = peers.at(-1);
    oldPeer.getStats = () => pending.promise;
    oldPeer.becomes('connected');
    await settle();
    assert.equal(reports(hass).length, 0);

    const reconnecting = call._connect();
    await answer(hass, 'session-2');
    await reconnecting;
    peers.at(-1).becomes('connected');
    pending.resolve(new Map([['audio', { type: 'outbound-rtp', kind: 'audio', packetsSent: 1 }]]));
    await settle();
    assert.deepEqual(
      reports(hass).map((message) => message.session_id),
      ['session-2'],
    );
  } finally {
    pending.resolve(new Map());
    call.stop();
  }
});

test('an integration without the command is not an error', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const hass = fakeHass();
  const call = newCall(hass);
  call.start();

  await answer(hass, 'session-1');
  peers.at(-1).becomes('connected');
  await settle();

  assert.equal(reports(hass).length, 1);
  assert.equal(call.state, CALL_STATE.LIVE);
  assert.equal(warn.mock.callCount(), 0);
  call.stop();
});

test('hanging up hands the device its peer slot back', async () => {
  const hass = fakeHass();
  const call = newCall(hass);
  call.start();
  const subscription = await answer(hass, 'session-1');
  const peer = peers.at(-1);
  peer.becomes('connected');

  call.stop();

  assert.equal(subscription.unsubscribed, true);
  assert.equal(peer.closed, true);
  assert.equal(call.state, CALL_STATE.CLOSED);
});

test('a call that fails lets go of the slot and the microphone at once', async () => {
  const track = new FakeTrack('audio');
  microphone = () => Promise.resolve(new FakeStream([track]));
  const hass = fakeHass();
  const call = newCall(hass);
  call.start();

  await until(() => hass.subscriptions.length === 1);
  const [subscription] = hass.subscriptions;
  await settle();
  subscription.callback({ type: 'error', code: 'webrtc_offer_failed', message: 'Max number of peers reached' });
  await until(() => call.state === CALL_STATE.ERROR);

  assert.match(call.error, /Max number of peers reached/);
  assert.equal(subscription.unsubscribed, true, 'nobody may be there to tap Dismiss');
  assert.equal(peers.at(-1).closed, true);
  assert.equal(track.stopped, true);
  assert.equal(call._reconnectTimer ?? null, null);
  microphone = () => Promise.resolve(new FakeStream([new FakeTrack('audio')]));
});

for (const connected of [false, true]) {
  test(`a signaling error after SDP releases the ${connected ? 'live' : 'connecting'} call`, async () => {
    const track = new FakeTrack('audio');
    microphone = () => Promise.resolve(new FakeStream([track]));
    const hass = fakeHass();
    let failures = 0;
    const call = newCall(hass, {
      onState: (session) => {
        if (session.state === CALL_STATE.ERROR) failures++;
      },
    });
    try {
      const started = call.start();
      const subscription = await answer(hass, 'session-1');
      await started;
      const peer = peers.at(-1);
      if (connected) peer.becomes('connected');
      assert.equal(call._signalTimer, null, 'SDP signaling has already finished');
      assert.equal(call.state, connected ? CALL_STATE.LIVE : CALL_STATE.CONNECTING);

      subscription.callback({ type: 'error', code: 'terminate', message: 'Max number of peers reached' });
      await settle();

      assert.equal(call.state, CALL_STATE.ERROR);
      assert.equal(call.error, 'Max number of peers reached');
      assert.ok(peer.closed);
      assert.ok(subscription.unsubscribed);
      assert.ok(track.stopped);
      assert.equal(call._reconnectTimer ?? null, null);
      assert.equal(hass.subscriptions.length, 1, 'a terminated call must not redial');
      subscription.callback({ type: 'error', message: 'duplicate' });
      await settle();
      assert.equal(failures, 1);
      assert.equal(call.error, 'Max number of peers reached');
    } finally {
      call.stop();
      microphone = () => Promise.resolve(new FakeStream([new FakeTrack('audio')]));
    }
  });
}

for (const [code, message, notice] of [
  ['call_ended', 'The call is over', 'call_over'],
  ['terminate', 'terminate', 'call_over'],
  ['replaced', 'The video was opened on another screen', 'video_elsewhere'],
]) {
  test(`a call that is over (${code}) is not a failed one`, async () => {
    const hass = fakeHass();
    const ended = [];
    const call = newCall(hass, { onEnded: (key) => ended.push(key) });
    const started = call.start();
    const subscription = await answer(hass, 'session-1');
    await started;
    peers.at(-1).becomes('connected');

    subscription.callback({ type: 'error', code, message });
    await settle();

    assert.deepEqual(ended, [notice]);
    assert.equal(call.state, CALL_STATE.CLOSED);
    assert.equal(call.error, null);
    assert.ok(subscription.unsubscribed, 'the device has its peer slot back');
  });
}

test('a view that drops while the bell rings does not come back by itself', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hass = fakeHass();
  const ended = [];
  const call = newCall(hass, { canReconnect: () => false, onEnded: (key) => ended.push(key) });
  call._micStream = null;
  call.stream = new FakeStream();
  call._scheduleReconnect();
  assert.equal(call.state, CALL_STATE.RECONNECTING);
  t.mock.timers.tick(2000);

  assert.deepEqual(ended, [undefined], 'back to rest, with nothing to explain');
  assert.equal(hass.subscriptions.length, 0, 'an offer now would answer the visitor');
});

test('a subscription rejected after the answer still fails the current call', async () => {
  const pending = deferred();
  const hass = fakeHass();
  hass.nextSubscription = pending;
  const call = newCall(hass);
  try {
    const started = call.start();
    await answer(hass, 'session-1');
    await started;
    const peer = peers.at(-1);
    pending.reject({ message: 'subscription lost' });
    await settle();
    assert.equal(call.state, CALL_STATE.ERROR);
    assert.equal(call.error, 'subscription lost');
    assert.ok(peer.closed);
  } finally {
    call.stop();
  }
});

test('duplicate answers during and after negotiation leave the call live', async (t) => {
  const hass = fakeHass();
  const call = newCall(hass);
  const pending = deferred();
  try {
    const started = call.start();
    await until(() => hass.subscriptions.length === 1);
    const [subscription] = hass.subscriptions;
    const peer = peers.at(-1);
    const applyAnswer = peer.setRemoteDescription.bind(peer);
    const setRemoteDescription = t.mock.method(peer, 'setRemoteDescription', async (description) => {
      await pending.promise;
      await applyAnswer(description);
    });
    const event = { type: 'answer', answer: 'v=0 answer' };
    subscription.callback({ type: 'session', session_id: 'session-1' });
    subscription.callback(event);
    subscription.callback(event);
    pending.resolve();
    await started;
    await settle();
    assert.equal(call.state, CALL_STATE.CONNECTING);
    peer.becomes('connected');
    subscription.callback(event);
    await settle();

    assert.equal(setRemoteDescription.mock.callCount(), 1);
    assert.equal(call.state, CALL_STATE.LIVE);
    assert.equal(call.error, null);
    assert.equal(peer.closed, false);
    assert.equal(subscription.unsubscribed, false);
  } finally {
    pending.resolve();
    call.stop();
  }
});

test('a failure applying the first answer still fails the call', async (t) => {
  const hass = fakeHass();
  const call = newCall(hass);
  try {
    const started = call.start();
    await until(() => hass.subscriptions.length === 1);
    const [subscription] = hass.subscriptions;
    const peer = peers.at(-1);
    t.mock.method(peer, 'setRemoteDescription', async () => {
      throw new Error('Invalid SDP');
    });
    subscription.callback({ type: 'answer', answer: 'invalid' });
    await started;

    assert.equal(call.state, CALL_STATE.ERROR);
    assert.equal(call.error, 'Invalid SDP');
    assert.ok(peer.closed);
    assert.ok(subscription.unsubscribed);
  } finally {
    call.stop();
  }
});

test('a late rejection from an older subscription cannot stop the replacement call', async () => {
  const pending = deferred();
  const hass = fakeHass();
  hass.nextSubscription = pending;
  const call = newCall(hass);
  try {
    const started = call.start();
    await answer(hass, 'session-1');
    await started;
    const reconnecting = call._connect();
    const replacement = await answer(hass, 'session-2');
    await reconnecting;
    const peer = peers.at(-1);
    peer.becomes('connected');
    // Repeated completion without an error remains harmless.
    replacement.callback({ type: 'answer', answer: 'v=0 answer' });
    await settle();
    pending.reject({ message: 'old subscription lost' });
    await settle();
    assert.equal(call.state, CALL_STATE.LIVE);
    assert.equal(call.error, null);
    assert.equal(peer.closed, false);
    assert.equal(replacement.unsubscribed, false);
  } finally {
    call.stop();
  }
});

test('hanging up while the browser asks for the microphone leaves none open', async () => {
  const track = new FakeTrack('audio');
  const prompt = deferred();
  microphone = () => prompt.promise;
  const hass = fakeHass();
  const call = newCall(hass);
  call.start();

  call.stop();
  prompt.resolve(new FakeStream([track]));
  await settle();
  await settle();

  assert.equal(track.stopped, true);
  assert.equal(hass.subscriptions.length, 0, 'an offer went out for a call already hung up');
  microphone = () => Promise.resolve(new FakeStream([new FakeTrack('audio')]));
});

test('the microphone button too: a late grant is closed, a late refusal stays quiet', async () => {
  const hass = fakeHass();
  const notices = [];
  const call = newCall(hass, { autoMic: false, onNotice: (key) => notices.push(key) });
  call.start();
  await answer(hass, 'session-1');
  peers.at(-1).becomes('connected');

  const granted = new FakeTrack('audio');
  const prompt = deferred();
  microphone = () => prompt.promise;
  const asking = call.setMic(true);
  call.stop();
  prompt.resolve(new FakeStream([granted]));
  await asking;

  assert.equal(granted.stopped, true);
  assert.equal(call.micActive, false);

  const late = newCall(fakeHass(), { autoMic: false, onNotice: (key) => notices.push(key) });
  const refusal = deferred();
  microphone = () => refusal.promise.then(() => Promise.reject(new Error('NotAllowedError')));
  const refusing = late.setMic(true);
  late.stop();
  refusal.resolve();
  await refusing;

  assert.deepEqual(notices, [], 'a refusal for a call that is over has nobody to tell');
  microphone = () => Promise.resolve(new FakeStream([new FakeTrack('audio')]));
});

test('an offer still on its way when the call ends is released when it lands', async () => {
  const hass = fakeHass();
  const reply = deferred();
  hass.nextSubscription = reply;
  const call = newCall(hass);
  call.start();

  await until(() => hass.subscriptions.length === 1);
  call.stop();
  reply.resolve();
  await settle();

  assert.equal(hass.subscriptions[0].unsubscribed, true);
});

test('reacquireMic stops the previous track and binds a fresh microphone track', async () => {
  const firstTrack = new FakeTrack('audio');
  const secondTrack = new FakeTrack('audio');
  let callCount = 0;
  microphone = () => {
    callCount += 1;
    return Promise.resolve(new FakeStream([callCount === 1 ? firstTrack : secondTrack]));
  };

  const hass = fakeHass();
  const call = newCall(hass);
  call.start();
  await answer(hass, 'session-1');
  peers.at(-1).becomes('connected');

  await call.reacquireMic();

  assert.equal(firstTrack.stopped, true);
  assert.equal(secondTrack.stopped, false);
  assert.equal(call.micActive, true);
  assert.equal(peers.at(-1).getSenders()[0].track, secondTrack);
  call.stop();
  microphone = () => Promise.resolve(new FakeStream([new FakeTrack('audio')]));
});

/** The page as the card sees it on a phone, or on a desktop. */
function page(t, { touch = true } = {}) {
  const [oldWindow, oldDocument] = [globalThis.window, globalThis.document];
  globalThis.window = Object.assign(new EventTarget(), {
    isSecureContext: true,
    matchMedia: () => ({ matches: touch }),
  });
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  t.after(() => {
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  return {
    leave(target, event) {
      document.visibilityState = 'hidden';
      globalThis[target].dispatchEvent(new Event(event));
    },
  };
}

for (const [target, event] of [
  ['window', 'blur'], // all that the Companion app sends on iOS
  ['document', 'visibilitychange'],
]) {
  test(`a phone that shows another app hangs up (${event})`, async (t) => {
    const { leave } = page(t);
    const ended = [];
    const call = newCall(fakeHass(), { autoMic: false, onEnded: (key) => ended.push(key) });
    call.start();
    leave(target, event);
    t.mock.timers.tick(1900);
    assert.deepEqual(ended, [], 'a glance at something else is not the end of the call');
    t.mock.timers.tick(200);
    assert.deepEqual(ended, [undefined]);
    assert.equal(call.state, CALL_STATE.CLOSED);
  });
}

test('whoever comes back at once is still in the call', async (t) => {
  const { leave } = page(t);
  const call = newCall(fakeHass(), { autoMic: false });
  call.start();
  leave('document', 'visibilitychange');
  t.mock.timers.tick(1000);
  document.visibilityState = 'visible';
  t.mock.timers.tick(5000);
  assert.notEqual(call.state, CALL_STATE.CLOSED);
  call.stop();
});

for (const [name, touch, options] of [
  ['a desktop keeps the call behind another window', false, {}],
  ['a card told not to keeps the call', true, { hangUpInBackground: false }],
]) {
  test(name, async (t) => {
    const { leave } = page(t, { touch });
    const call = newCall(fakeHass(), { autoMic: false, ...options });
    call.start();
    leave('document', 'visibilitychange');
    t.mock.timers.tick(5000);
    assert.notEqual(call.state, CALL_STATE.CLOSED);
    call.stop();
  });
}

test('a call that is over no longer watches the page', async (t) => {
  const { leave } = page(t);
  const ended = [];
  const call = newCall(fakeHass(), { autoMic: false, onEnded: (key) => ended.push(key) });
  call.start();
  leave('window', 'blur');
  call.stop();
  t.mock.timers.tick(5000);
  leave('window', 'blur');
  t.mock.timers.tick(5000);
  assert.deepEqual(ended, []);
});

const candidatesOf = (hass) =>
  hass.sent
    .filter((message) => message.type === 'camera/webrtc/candidate')
    .map((message) => message.candidate.candidate);
const MDNS = 'candidate:1 1 udp 2113937151 0f3d.local 50000 typ host';
const PUBLIC = 'candidate:2 1 udp 1677729535 203.0.113.7 50000 typ srflx';

for (const [name, state, expected] of [
  ['names of the home network are sent last', 'checking', [PUBLIC, MDNS]],
  ['and not at all once the call is connected', 'connected', [PUBLIC]],
]) {
  test(name, async (t) => {
    const hass = fakeHass();
    const call = newCall(hass, { autoMic: false });
    call.start();
    await answer(hass, 'session-1');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const pc = peers.at(-1);
    for (const candidate of [MDNS, PUBLIC])
      pc.onicecandidate({ candidate: { candidate, sdpMLineIndex: 0, sdpMid: '0' } });
    assert.deepEqual(candidatesOf(hass), [PUBLIC]);
    pc.connectionState = state;
    t.mock.timers.tick(2000);
    assert.deepEqual(candidatesOf(hass), expected);
    call.stop();
  });
}
