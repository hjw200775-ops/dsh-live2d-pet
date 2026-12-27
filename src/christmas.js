import { channel } from 'node:diagnostics_channel';
import { homedir } from 'node:os';
import path from 'node:path';

export const name = 'deepseek-live2d-christmas';
// The host may load the two entry points through different module caches.
// Query live subscriptions instead of persisting a second "enabled" flag.
const query = channel('dsh-deepseek-live2d.wardrobe.v1');
export function enabledFor(state) {
  const request = {state: path.resolve(state), enabled: false};
  query.publish(request);
  return request.enabled === true;
}

export function apply(ctx) {
  return attach(ctx, path.join(homedir(), '.dsh', 'live2d'));
}

export function attach(ctx, state) {
  const own = path.resolve(state);
  ctx.effect(() => {
    const answer = req => { if (req?.state === own) req.enabled = true; };
    query.subscribe(answer);
    return () => { query.unsubscribe(answer); };
  });
}
