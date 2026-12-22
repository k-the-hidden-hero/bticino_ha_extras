/**
 * Play the received audio even if the station's video never supplies a frame.
 * Returns the play() promise when it starts playback, so a caller can tell a
 * refused autoplay, and null otherwise.
 */
export function syncCallAudio(player, stream, muted, resume = false) {
  if (!player) return null;
  const tracks = stream?.getAudioTracks() || [];
  const previous = player.srcObject?.getAudioTracks() || [];
  const changed = tracks.length !== previous.length || tracks.some((track, index) => track !== previous[index]);
  player.muted = muted;
  if (changed) player.srcObject = tracks.length ? new MediaStream(tracks) : null;
  if (!player.srcObject || !(changed || (resume && !muted && player.paused))) return null;
  const played = player.play();
  played?.catch?.(() => {});
  return played ?? null;
}
