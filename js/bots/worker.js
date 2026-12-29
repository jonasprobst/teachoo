// Runs the bots off the main thread. It is sent a player's view, never the game state.
import { act } from './bots.js';

self.onmessage = ({ data: { id, view, level, what } }) => {
  try {
    self.postMessage({ id, action: act(view, level, what) });
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
