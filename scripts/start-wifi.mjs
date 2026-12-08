import { spawn } from 'node:child_process';
import net from 'node:net';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const host = '0.0.0.0';
const ports = [3006, 3007, 3008, 3009, 3010];

function canListen(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') resolve(false);
      else reject(error);
    });
    server.listen(port, host, () => server.close((error) => {
      if (error) reject(error);
      else resolve(true);
    }));
  });
}

async function start() {
  for (const port of ports) {
    if (!await canListen(port)) continue;

    if (port !== ports[0]) console.log(`Cong 3006 dang ban. StreamX se dung cong ${port}.`);
    console.log('Dia chi tren dien thoai cung Wi-Fi:');
    for (const [name, addresses] of Object.entries(networkInterfaces())) {
      for (const address of addresses ?? []) {
        if (address.family === 'IPv4' && !address.internal) {
          console.log(`  ${name}: http://${address.address}:${port}/`);
        }
      }
    }
    console.log(`Tren may tinh: http://localhost:${port}/\n`);

    const server = spawn(process.execPath, [
      fileURLToPath(import.meta.resolve('next/dist/bin/next')), 'start', '--hostname', host, '--port', String(port),
    ], { stdio: 'inherit' });
    server.on('error', (error) => {
      console.error(error);
      process.exitCode = 1;
    });
    server.on('exit', (code) => { process.exitCode = code ?? 1; });
    return;
  }
  throw new Error('Khong co cong trong tu 3006 den 3010.');
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
