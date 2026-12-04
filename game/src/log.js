// KESTREL Deep Survey — the survey log and discovery banners. One job: record what the
// crew found (with the day it happened) and raise a banner the player cannot miss.
export function addLog(state, text) {
  state.log.push({ day: state.day, text });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export function setBanner(state, text, sub, seconds) {
  state.banner = { text, sub, until: state.time + seconds };
}
