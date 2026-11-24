import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectPath = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const unityCli = path.join(process.env.USERPROFILE, 'AppData/Local/Unity/bin/unity.exe');
const child = spawn(unityCli, ['mcp', '--project-path', projectPath], {
  cwd: projectPath,
  windowsHide: true,
  stdio: ['pipe', 'pipe', 'pipe'],
});
const pending = new Map();
let sequence = 0;
let stderr = '';
child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000); });
child.on('error', error => {
  for (const request of pending.values()) request.reject(error);
});
child.on('exit', code => {
  for (const request of pending.values()) request.reject(new Error(`Unity MCP exited (${code}): ${stderr}`));
});
createInterface({ input: child.stdout }).on('line', line => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  clearTimeout(request.timer);
  if (message.error) request.reject(new Error(JSON.stringify(message.error)));
  else request.resolve(message.result);
});
function request(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timeout: ${method}. ${stderr}`));
    }, 30000);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}
try {
  const initialization = await request('initialize', {
    protocolVersion: '2025-03-26', capabilities: {},
    clientInfo: { name: 'ProjectN-Grok-QA-Preflight', version: '0.1.0' },
  });
  console.log(JSON.stringify({ serverInfo: initialization.serverInfo }));
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const listing = await request('tools/list');
  await writeFile(new URL('./unity-tools.json', import.meta.url), JSON.stringify(listing, null, 2));
  console.log(JSON.stringify(listing.tools?.map(tool => ({
    name: tool.name, description: tool.description, annotations: tool.annotations,
  })), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  for (const item of pending.values()) clearTimeout(item.timer);
  child.kill();
}
