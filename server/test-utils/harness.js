import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');

export function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taskboard-test-'));
  return { dir, dbPath: path.join(dir, 'taskboard.db') };
}

export function cleanupTemp(temp) {
  if (temp?.dir) fs.rmSync(temp.dir, { recursive: true, force: true });
}

export async function startServer({ dbPath }) {
  const child = spawn(process.execPath, ['index.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      PORT: '0',
      DB_PATH: dbPath,
      JWT_SECRET: 'taskboard-test-secret',
      CLIENT_ORIGIN: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Server did not start in time. Output:\n${output}`)),
      15000
    );
    const onData = (chunk) => {
      output += chunk.toString();
      const match = output.match(/http:\/\/localhost:(\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('exit', (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timer);
        reject(new Error(`Server exited (${code}). Output:\n${output}`));
      }
    });
  });

  const base = `http://127.0.0.1:${port}`;

  async function request(method, pathName, { body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${base}${pathName}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: res.status, data };
  }

  async function close() {
    if (child.exitCode !== null) return;
    child.kill();
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  return { base, request, close, child, output: () => output };
}

export function createClient(request) {
  const client = {
    token: null,
    call(method, pathName, body) {
      return request(method, pathName, { body, token: client.token });
    },
  };
  return client;
}
