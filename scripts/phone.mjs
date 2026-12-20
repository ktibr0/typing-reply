import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { preview } from 'vite';

const root = resolve(import.meta.dirname, '..');
const port = 4186;
const host = '127.0.0.1';
const url = `http://${host}:${port}/?lang=ru`;
const endpoint = 'tcp:' + port;
const executable = existsSync('C:/adb/adb.exe') ? 'C:/adb/adb.exe' : 'adb';

// -d selects one USB device only. Never fall back to wireless ADB or an emulator.
function adb(...args) {
  return execFileSync(executable, ['-d', ...args], {
    encoding: 'utf8', windowsHide: true, timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function mappedPort() {
  const mappings = adb('reverse', '--list').split(/\r?\n/).map(line => line.trim().split(/\s+/));
  return mappings.find(row => row.at(-2) === endpoint)?.at(-1);
}

function connect() {
  try {
    adb('get-state');
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Установи Android Platform Tools и добавь adb в PATH.');
    throw new Error('Подключи один Android по USB, включи отладку по USB и разреши её на экране телефона. Затем повтори запуск.');
  }
  const target = mappedPort();
  if (target && target !== endpoint) throw new Error('Порт 4186 на телефоне уже перенаправлен другим приложением.');
  if (!target) {
    adb('reverse', '--no-rebind', endpoint, endpoint);
    process.on('exit', () => {
      try {
        if (mappedPort() === endpoint) adb('reverse', '--remove', endpoint);
      } catch { /* The cable may already be unplugged. */ }
    });
  }
  try {
    const result = adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, '-p', 'com.android.chrome');
    if (/Error:/i.test(result)) throw new Error();
  } catch {
    console.log('Открой адрес вручную в Chrome на телефоне.');
  }
  console.log('Дождись «Готово к работе без сети» и нажми «Установить».');
  console.log('После установки отключи кабель и запусти «Письменность» с главного экрана.');
}

async function serve() {
  try {
    return await preview({
      configFile: false, root, appType: 'mpa',
      preview: { host, port, strictPort: true, headers: { 'Cache-Control': 'no-cache' } },
    });
  } catch (error) {
    if (error.code !== 'EADDRINUSE' && error.message !== `Port ${port} is already in use`) throw error;
    // Reconnecting the cable can leave the first preview running. Never forward another site.
    for (const file of ['sw.js', 'index.html']) {
      const local = await readFile(resolve(root, 'dist', file), 'utf8');
      const remote = await fetch(new URL(file, url), { redirect: 'error', signal: AbortSignal.timeout(2500) });
      if (!remote.ok || await remote.text() !== local) throw new Error('Порт 4186 занят другой сборкой или программой.');
    }
    console.log('Эта сборка уже запущена на ПК.');
  }
}

try {
  if (!existsSync(resolve(root, 'dist/sw.js'))) throw new Error('Сначала выполни npm run build.');
  const server = await serve();
  try {
    if (!process.argv.includes('--serve-only')) connect();
    console.log(url, '\nДля остановки нажми Ctrl+C.');
    if (!server && process.stdin?.isTTY) process.stdin.resume();
    process.once('SIGINT', () => process.exit(0));
  } catch (error) {
    await server?.close();
    throw error;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
