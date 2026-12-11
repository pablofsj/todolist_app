#!/usr/bin/env node
/**
 * Expone el puerto adb de un emulador que escucha en el localhost de Windows
 * para que un adb server de WSL pueda conectarse (WSL no ve el localhost de Windows).
 *
 * Uso: node scripts/adb-proxy.mjs <puerto-escucha> <puerto-emulador>
 */
import { connect, createServer } from 'node:net';

const [listen = 6555, target = 5555] = process.argv.slice(2).map(Number);

createServer((socket) => {
  const upstream = connect({ host: '127.0.0.1', port: target }, () => {
    socket.pipe(upstream).pipe(socket);
  });

  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
}).listen(listen, '0.0.0.0', () => {
  console.log(`adb proxy 0.0.0.0:${listen} -> 127.0.0.1:${target}`);
});
