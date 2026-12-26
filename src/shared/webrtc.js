/**
 * One WebRTC call with a BTicino intercom, for both cards in this repository.
 *
 * The exchange is the one bticino_ha_extras proved against the BNC1 firmware,
 * and the three things that look odd are the three that matter:
 *
 *  - the audio transceiver always sends real RTP, silence when the microphone
 *    is off, because the device opens its own microphone only once packets
 *    actually arrive - an SDP direction of sendrecv is not enough;
 *  - video is offered only to units that have a camera, so a Call Home to the
 *    indoor monitor negotiates audio alone instead of collecting a rejected
 *    m-section;
 *  - camera/webrtc/offer answers with a stream of events (session, answer,
 *    candidate) rather than a single result, so it is a subscription on the
 *    connection the page already has, the way Home Assistant's own player
 *    sends it.
 *
 * The caller gets a MediaStream, a state and two callbacks: `onState` for what
 * the card draws, `onEnded` for a call that is over and `onNotice` for what
 * the user should be told. Everything the
 * device needs and the user never sees stays in here.
 */

export const CALL_STATE = {
  CONNECTING: 'connecting',
  LIVE: 'live',
  RECONNECTING: 'reconnecting',
  ERROR: 'error',
  CLOSED: 'closed',
};

const DOMAIN = 'bticino_intercom';

const stopTracks = (stream) => {
  for (const track of stream?.getTracks?.() || []) track.stop();
};

// The codes of a call that is over although nothing went wrong, and the notice
// that says why. A refusal by the device has one of the last two codes too, but
// it comes with a message of its own.
const ENDINGS = {
  call_ended: 'call_over',
  replaced: 'video_elsewhere',
  busy: 'video_elsewhere',
  terminate: 'call_over',
  rescind: 'call_over',
};
const endingOf = ({ code, message }) =>
  ['terminate', 'rescind'].includes(code) && message && message !== code ? undefined : ENDINGS[code];

const SIGNALING_TIMEOUT = 15000;
const RECONNECT_DELAY = 2000;
const MAX_RECONNECTS = 3;
const AUDIO_RTP_WAIT = 1200;
const AUDIO_RTP_POLL = 75;
const LOCAL_CANDIDATE_DELAY = 2000;
const BACKGROUND_GRACE = 2000;

// In a ring the device sends H264 with the number of its own offer, whatever
// the answer says.
const DEVICE_H264 = '96';

/**
 * The browser's offer, with the device's number for H264.
 *
 * A browser reads each packet by the numbers of its own offer, and in Chrome 96
 * is VP8: an answered ring was heard and never seen. The format that had the
 * number takes the one H264 leaves. In a live view the device follows the offer.
 */
function withDeviceNumber(sdp) {
  const h264 = sdp.match(/^a=fmtp:(\d+) .*packetization-mode=1/m)?.[1];
  if (!h264) return sdp;
  const swap = (number) => ({ [DEVICE_H264]: h264, [h264]: DEVICE_H264 })[number] ?? number;
  return sdp.replace(/^m=video .*|^a=(?:rtpmap|fmtp|rtcp-fb):\d+|\bapt=\d+/gm, (text) => text.replace(/\d+/g, swap));
}

/** Give the device a chance to receive audio RTP before taking a ring off hold. */
async function waitForOutgoingAudio(pc, isCurrent) {
  let timer;
  let expired = false;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      expired = true;
      resolve();
    }, AUDIO_RTP_WAIT);
  });
  try {
    while (!expired && isCurrent()) {
      const stats = await Promise.race([pc.getStats(), deadline]);
      if (!stats) return;
      for (const row of stats.values()) {
        if (row.type === 'outbound-rtp' && (row.kind || row.mediaType) === 'audio' && row.packetsSent > 0) return;
      }
      // The media report must still go out when stats are delayed or incomplete.
      await Promise.race([new Promise((resolve) => setTimeout(resolve, AUDIO_RTP_POLL)), deadline]);
    }
  } catch {
    // Some clients cannot supply RTP statistics. The connected peer still works.
  } finally {
    clearTimeout(timer);
  }
}

/** Chromium is the only engine the device's firmware negotiates correctly. */
export const isChromium = () => {
  const ua = navigator.userAgent;
  if (/Firefox|FxiOS/i.test(ua)) return false;
  if (/Edg\/|Chrome\/|CriOS/i.test(ua) && !/OPR\//i.test(ua)) return true;
  return !/Safari/i.test(ua);
};

export class BticinoCallSession {
  constructor(
    hass,
    {
      entityId,
      wantsVideo,
      autoMic = true,
      maxReconnects = MAX_RECONNECTS,
      canReconnect = () => true,
      hangUpInBackground = true,
      onState,
      onEnded,
      onNotice,
    },
  ) {
    this.hass = hass;
    this.entityId = entityId;
    this.wantsVideo = !!wantsVideo;
    // asking for the microphone up front costs a prompt; a card whose own
    // option says not to can leave it to the button
    this.autoMic = autoMic !== false;
    this.maxReconnects = maxReconnects;
    // an offer sent while the bell rings answers the visitor, so only the card
    // knows whether a view that dropped may come back by itself
    this.canReconnect = canReconnect;
    this.hangUpInBackground = hangUpInBackground;
    this.onState = onState || (() => {});
    // nothing went wrong, so the card goes back to rest instead of showing an
    // error; the notice says why, if there is something to say
    this.onEnded = onEnded || (() => {});
    // something the user should read, rather than a state the card draws
    this.onNotice = onNotice || (() => {});
    this.stream = new MediaStream();
    this.state = CALL_STATE.CONNECTING;
    this.micActive = false;
    this.error = null;
    this._wanted = true;
    // every connection attempt has a number, so that work still awaiting a
    // reply from the browser or the server can tell it has been overtaken
    this._attempt = 0;
    this._reconnects = 0;
    this._pendingCandidates = [];
  }

  _set(state, error = null) {
    this.state = state;
    this.error = error;
    this.onState(this);
  }

  /** Whether the attempt that started a piece of work is still the one wanted. */
  _current(attempt) {
    return this._wanted && attempt === this._attempt;
  }

  async start() {
    if (this.hangUpInBackground) this._watchBackground();
    this._audioCtx = new AudioContext();
    // Asking once up front means the first words are not lost to a prompt.
    if (this.autoMic && window.isSecureContext && navigator.mediaDevices?.getUserMedia) {
      let microphone = null;
      try {
        microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        microphone = null;
      }
      // hung up while the browser was asking: the microphone it just handed
      // over must not stay open behind a card that has gone back to rest
      if (!this._wanted) {
        stopTracks(microphone);
        return;
      }
      this._micStream = microphone;
    }
    if (this._wanted) await this._connect();
  }

  /**
   * Hangs up when the phone shows another app: nothing removes the card then,
   * and the device goes on streaming to nobody. A desktop is left alone, where
   * people talk with the page behind another window. The Companion app on iOS
   * only sends `blur`, which also comes while the page stays on screen.
   */
  _watchBackground() {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    let timer;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.visibilityState === 'hidden') this._end();
      }, BACKGROUND_GRACE);
    };
    window.addEventListener('blur', check);
    document.addEventListener('visibilitychange', check);
    this._unwatchBackground = () => {
      clearTimeout(timer);
      window.removeEventListener('blur', check);
      document.removeEventListener('visibilitychange', check);
    };
  }

  async _connect() {
    this._attempt += 1;
    const attempt = this._attempt;
    this._set(this._reconnects ? CALL_STATE.RECONNECTING : CALL_STATE.CONNECTING);
    const keepMic = this._micStream;
    this._micStream = null;
    this._closeConnection();
    this._micStream = keepMic;

    try {
      if (this._audioCtx?.state === 'suspended') this._audioCtx.resume().catch(() => {});
      if (!this._current(attempt)) return;
      const oscillator = this._audioCtx.createOscillator();
      oscillator.frequency.value = 0;
      const destination = this._audioCtx.createMediaStreamDestination();
      oscillator.connect(destination);
      oscillator.start();
      this._oscillator = oscillator;
      this._silenceStream = destination.stream;
      this._silenceTrack = this._silenceStream.getAudioTracks()[0];

      const iceServers = await this._iceServers();
      if (!this._current(attempt)) return;
      this._pc = new RTCPeerConnection({ iceServers, rtcpMuxPolicy: 'require' });

      const micTrack = this._micStream?.getAudioTracks()?.[0];
      this._pc.addTransceiver(micTrack || this._silenceTrack, {
        direction: 'sendrecv',
        streams: [this._silenceStream],
      });
      if (this.wantsVideo) this._pc.addTransceiver('video', { direction: 'recvonly' });
      this._micSender = micTrack ? this._pc.getSenders().find((sender) => sender.track?.kind === 'audio') : null;
      this.micActive = !!micTrack;

      this.stream = new MediaStream();
      this._pc.ontrack = (event) => {
        this.stream.addTrack(event.track);
        this.onState(this);
      };
      this._pc.onconnectionstatechange = () => {
        const state = this._pc?.connectionState;
        if (state === 'connected') {
          this._reconnects = 0;
          this._reportConnected();
          this._set(CALL_STATE.LIVE);
        } else if (this._wanted && ['disconnected', 'failed', 'closed'].includes(state)) {
          this._scheduleReconnect();
        }
      };
      this._pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const candidate = {
          candidate: event.candidate.candidate,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          sdpMid: event.candidate.sdpMid,
        };
        const send = () => {
          if (this._sessionId) this._sendCandidate(candidate);
          else this._pendingCandidates.push(candidate);
        };
        // Outside the home nobody can resolve these names, and the device
        // spends seconds on them before it tries the addresses that work.
        if (!candidate.candidate.includes('.local ')) send();
        else {
          setTimeout(() => {
            if (this._current(attempt) && this._pc?.connectionState !== 'connected') send();
          }, LOCAL_CANDIDATE_DELAY);
        }
      };

      const offer = await this._pc.createOffer();
      if (!this._current(attempt)) return;
      const changed = { type: 'offer', sdp: withDeviceNumber(offer.sdp) };
      // a browser that takes no changes still has the live view
      await this._pc.setLocalDescription(changed).catch(() => this._pc.setLocalDescription(offer));
      if (!this._current(attempt)) return;
      await this._signal(this._pc.localDescription.sdp, attempt);
    } catch (err) {
      if (this._current(attempt)) this._over(err);
    }
  }

  async _iceServers() {
    const fallback = [{ urls: 'stun:stun.l.google.com:19302' }];
    try {
      const config = await this.hass.callWS({
        type: 'camera/webrtc/get_client_config',
        entity_id: this.entityId,
      });
      const servers = config?.configuration?.iceServers;
      if (!servers?.length) return fallback;
      // TCP relays and turns: never complete with this device
      const usable = servers
        .map((server) => {
          const urls = (Array.isArray(server.urls) ? server.urls : [server.urls]).filter(
            (url) => !url.includes('transport=tcp') && !url.startsWith('turns:'),
          );
          return urls.length ? { ...server, urls } : null;
        })
        .filter(Boolean);
      return usable.length ? usable : fallback;
    } catch {
      return fallback;
    }
  }

  /**
   * The offer goes out on the connection the page already has, as Home
   * Assistant's own player sends it. A socket of its own would have to log in
   * again with an access token that lasts thirty minutes, and on a kiosk or a
   * Companion app left open for hours that token has long expired by the
   * time the bell goes.
   */
  _signal(offerSdp, attempt) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let answerReceived = false;
      const finish = (err) => {
        if (settled) {
          // Applying the answer finishes negotiation, but the subscription
          // keeps delivering errors such as the device ending the call.
          if (err && this._current(attempt)) this._over(err);
          return;
        }
        settled = true;
        clearTimeout(this._signalTimer);
        this._signalTimer = null;
        if (err) reject(err);
        else resolve();
      };
      this._signalTimer = setTimeout(() => finish(new Error('signaling timeout')), SIGNALING_TIMEOUT);

      this.hass.connection
        .subscribeMessage(
          (event) => {
            if (!this._current(attempt)) return;
            if (event.type === 'answer') {
              // Claim the answer before applying it, since another can arrive
              // while setRemoteDescription is still pending.
              if (answerReceived) return;
              answerReceived = true;
            }
            this._onSignal(event, finish);
          },
          { type: 'camera/webrtc/offer', entity_id: this.entityId, offer: offerSdp },
          // should the main connection drop and come back, resubscribing would
          // send this offer a second time, and the device would give a second
          // peer slot to a session nobody is reading any more
          { resubscribe: false },
        )
        .then((unsubscribe) => {
          // the call may have ended while the offer was on its way
          if (this._current(attempt)) this._unsubscribe = unsubscribe;
          else this._release(unsubscribe);
        })
        .catch((err) => finish(new Error(err?.message || err?.code || 'offer rejected')));
    });
  }

  async _onSignal(event, finish) {
    if (event.type === 'session') {
      this._sessionId = event.session_id;
      for (const candidate of this._pendingCandidates) this._sendCandidate(candidate);
      this._pendingCandidates = [];
      if (this._pc?.connectionState === 'connected') this._reportConnected();
    } else if (event.type === 'answer') {
      try {
        await this._pc.setRemoteDescription({ type: 'answer', sdp: event.answer });
        finish();
      } catch (err) {
        finish(err);
      }
    } else if (event.type === 'candidate' && event.candidate) {
      try {
        await this._pc.addIceCandidate({
          candidate: event.candidate.candidate,
          sdpMLineIndex: event.candidate.sdp_m_line_index ?? event.candidate.sdpMLineIndex ?? 0,
        });
      } catch {
        /* a candidate we cannot use is not fatal */
      }
    } else if (event.type === 'error') {
      const err = new Error(event.message || event.code || 'signaling error');
      finish(Object.assign(err, { ending: endingOf(event) }));
    }
  }

  _sendCandidate(candidate) {
    this.hass
      .callWS({
        type: 'camera/webrtc/candidate',
        entity_id: this.entityId,
        session_id: this._sessionId,
        candidate,
      })
      .catch(() => {
        /* one candidate the server would not take is not the end of the call */
      });
  }

  /**
   * Tells the integration that this session's media is up.
   *
   * Answering a ring takes one message more than the handshake: the device
   * keeps the call muted until the session is told to unmute, and that
   * message is a toggle (k-the-hidden-hero/bticino_intercom#72). Only the
   * integration can tell an answered ring from a view nobody was called for,
   * and only the browser knows when the media is up, so the card reports the
   * fact - on every connection, reconnects included, each with the session it
   * belongs to - and the integration decides, once, whether there is
   * anything to unmute. An integration without the command answers
   * unknown_command, which only means there is nobody to tell.
   */
  async _reportConnected() {
    const sessionId = this._sessionId;
    if (!sessionId) return;
    const pc = this._pc;
    const attempt = this._attempt;
    const isCurrent = () =>
      this._current(attempt) && this._pc === pc && this._sessionId === sessionId && pc?.connectionState === 'connected';
    if (pc?.getStats) await waitForOutgoingAudio(pc, isCurrent);
    if (!isCurrent()) return;
    this.hass
      .callWS({ type: `${DOMAIN}/webrtc_connected`, entity_id: this.entityId, session_id: sessionId })
      .catch((err) => {
        if (err?.code !== 'unknown_command') console.warn('[bticino] webrtc_connected:', err?.message || err);
      });
  }

  _scheduleReconnect() {
    if (!this._wanted || this._reconnectTimer) return;
    this._reconnects += 1;
    if (this._reconnects > this.maxReconnects) {
      this._fail('connection lost');
      return;
    }
    this._set(CALL_STATE.RECONNECTING);
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (!this._wanted) return;
      if (this.canReconnect()) this._connect();
      else this._end();
    }, RECONNECT_DELAY);
  }

  /** Swap the silence the device needs for the real microphone, and back. */
  async setMic(on) {
    if (on === this.micActive) return;
    if (!on) {
      if (this._micSender && this._silenceTrack) await this._micSender.replaceTrack(this._silenceTrack);
      this._stopMicStream();
      this.micActive = false;
      this.onState(this);
      return;
    }
    await this.reacquireMic();
  }

  /** Release any stale/background capture and acquire a fresh foreground mic track. */
  async reacquireMic() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.onNotice('mic_insecure');
      return;
    }
    const attempt = this._attempt;
    let microphone = null;
    try {
      if (this._audioCtx?.state === 'suspended') this._audioCtx.resume().catch(() => {});
      if (this._micSender && this._silenceTrack) {
        await this._micSender.replaceTrack(this._silenceTrack).catch(() => {});
      }
      this._stopMicStream();
      microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      // hung up, or reconnected, while the browser was asking: this call has
      // no sender left to give the microphone to
      const sender = this._current(attempt)
        ? this._micSender ||
          this._pc?.getTransceivers?.()?.find((tx) => tx.receiver?.track?.kind === 'audio')?.sender ||
          this._pc?.getSenders()?.find((item) => item.track?.kind === 'audio')
        : null;
      if (!sender) {
        stopTracks(microphone);
        return;
      }
      await sender.replaceTrack(microphone.getAudioTracks()[0]);
      this._micStream = microphone;
      this._micSender = sender;
      this.micActive = true;
    } catch {
      stopTracks(microphone);
      if (!this._current(attempt)) return;
      // a denial is silent otherwise, and the user keeps pressing the button
      this.micActive = false;
      this.onNotice('mic_denied');
    }
    this.onState(this);
  }

  _stopMicStream() {
    stopTracks(this._micStream);
    this._micStream = null;
  }

  /** Ends a subscription, which is what hands the device its peer slot back. */
  _release(unsubscribe) {
    if (!unsubscribe) return;
    try {
      Promise.resolve(unsubscribe()).catch(() => {});
    } catch {
      /* the connection is gone already, and the session went with it */
    }
  }

  _closeConnection() {
    this._stopMicStream();
    if (this._signalTimer) {
      clearTimeout(this._signalTimer);
      this._signalTimer = null;
    }
    if (this._pc) {
      this._pc.ontrack = null;
      this._pc.onconnectionstatechange = null;
      this._pc.onicecandidate = null;
      try {
        this._pc.close();
      } catch {
        /* already gone */
      }
      this._pc = null;
    }
    const unsubscribe = this._unsubscribe;
    this._unsubscribe = null;
    this._release(unsubscribe);
    if (this._oscillator) {
      try {
        this._oscillator.stop();
      } catch {
        /* already stopped */
      }
      this._oscillator = null;
    }
    this._micSender = null;
    this._silenceTrack = null;
    this._silenceStream = null;
    this._sessionId = null;
    this._pendingCandidates = [];
  }

  /** Lets go of everything the call holds: device slot, microphone, audio. */
  _teardown() {
    this._wanted = false;
    this._unwatchBackground?.();
    // anything still awaiting a reply belongs to an attempt that is over
    this._attempt += 1;
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    this._closeConnection();
    if (this._audioCtx) {
      try {
        this._audioCtx.close();
      } catch {
        /* already closed */
      }
      this._audioCtx = null;
    }
    this.micActive = false;
  }

  /**
   * A call that cannot go on releases the device at once. On a kiosk nobody
   * may be there to tap Dismiss, and until the subscription is closed the
   * bridge keeps one of its few peer slots for a call that is not coming.
   */
  _fail(message) {
    this._teardown();
    this._set(CALL_STATE.ERROR, message);
  }

  _end(notice) {
    this.stop();
    this.onEnded(notice);
  }

  _over(err) {
    if (err?.ending) this._end(err.ending);
    else this._fail(err?.message || String(err));
  }

  stop() {
    this._teardown();
    this._set(CALL_STATE.CLOSED);
  }
}
