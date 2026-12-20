import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
const source = readFileSync(new URL('../public/metrics.js', import.meta.url), 'utf8');
const site = 'https://ministry.ktibr.ru';
function sandbox(options: { direct?: boolean; origin?: string; domain?: string } = {}) {
  const listeners: ((event: { source: object; origin: string; data: unknown }) => void)[] = [];
  const tags: Record<string, unknown>[] = [];
  const parent = {};
  const window = {
    parent: parent as object, origin: options.origin ?? 'null',
    ym: undefined as undefined | { a?: IArguments[] },
    addEventListener: (_: string, callback: typeof listeners[number]) => listeners.push(callback),
  };
  if (options.direct) window.parent = window;
  runInNewContext(source, { window, location: { origin: options.domain ?? site }, document: {
    createElement: () => ({}), head: { append: (tag: Record<string, unknown>) => tags.push(tag) },
  } });
  const send = (data: unknown, origin = site, sender: object = parent) => listeners.forEach(callback => callback({ source: sender, origin, data }));
  const calls = () => (window.ym?.a ?? []).map(args => Array.from(args));
  return { listeners, tags, send, calls };
}
it('refuses direct, unsandboxed, and foreign-domain execution', () => {
  for (const options of [{ direct: true }, { origin: site }, { domain: 'https://other.invalid' }]) {
    const env = sandbox(options);
    env.send('view');
    expect(env.listeners).toHaveLength(0);
    expect(env.calls()).toEqual([]);
    expect(env.tags).toEqual([]);
  }
});
it('accepts only explicit parent consent and fixed anonymous events', () => {
  const env = sandbox();
  env.send('video_created');
  env.send('view', 'https://other.invalid');
  env.send('view', site, {});
  env.send({ type: 'view', text: 'PRIVATE_USER_TEXT' });
  expect(env.calls()).toEqual([]);
  expect(env.tags).toEqual([]);
  env.send('view');
  env.send('view');
  expect(env.calls()).toEqual([
    [115233450, 'init', {
      defer: true, url: site + '/', referrer: '', sendTitle: false, disableYtm: true,
      webvisor: false, clickmap: false, trackLinks: false, trackHash: false,
      accurateTrackBounce: false, ecommerce: false,
    }],
    [115233450, 'hit', site + '/', { referer: '' }],
  ]);
  env.send({ type: 'video_created', text: 'PRIVATE_USER_TEXT' });
  env.send('PRIVATE_USER_TEXT');
  env.send('video_created', site, {});
  expect(env.calls()).toHaveLength(2);
  env.send('video_created');
  expect(env.calls()[2]).toEqual([115233450, 'reachGoal', 'video_created']);
  expect(JSON.stringify(env.calls())).not.toContain('PRIVATE_USER_TEXT');
  expect(env.tags).toEqual([{ async: true, referrerPolicy: 'no-referrer', src: 'https://mc.yandex.ru/metrika/tag.js?id=115233450' }]);
});
