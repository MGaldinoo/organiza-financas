// Roda o projeto inteiro no computador, com um banco de mentira na memória.
// Uso: npm install --no-save @electric-sql/pglite && node testes/local.mjs
// Depois abra http://localhost:8080. O código de convite é TESTE.

import { createServer } from 'node:http';
import { cp, readFile, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { PGlite } from '@electric-sql/pglite';

const raiz = new URL('../', import.meta.url);
const banco = new PGlite();
await banco.exec(await readFile(new URL('servidor/banco.sql', raiz), 'utf8'));

// Imita o endereço de SQL por HTTP do Neon
createServer(async (pedido, resposta) => {
  const { query, params } = JSON.parse(await new Response(Readable.toWeb(pedido)).text());
  try {
    const { rows } = await banco.query(query, params);
    const comoTexto = rows.map((linha) => Object.fromEntries(
      Object.entries(linha).map(([nome, valor]) => [nome, valor === null ? null : String(valor)])));
    resposta.end(JSON.stringify({ rows: comoTexto }));
  } catch (erro) {
    resposta.writeHead(400).end(JSON.stringify({ message: erro.message }));
  }
}).listen(8081);

process.env.DATABASE_URL = 'postgres://teste@teste.local/teste';
process.env.SQL_URL = 'http://localhost:8081';
process.env.CONVITE = 'TESTE';

// Monta a mesma pasta que vai para o Neon
await rm(new URL('publicar/', raiz), { recursive: true, force: true });
await cp(new URL('servidor/', raiz), new URL('publicar/', raiz), { recursive: true });
await cp(new URL('site/', raiz), new URL('publicar/site/', raiz), { recursive: true });
const { default: servidor } = await import('../publicar/index.mjs');

createServer(async (pedido, resposta) => {
  const temCorpo = !['GET', 'HEAD'].includes(pedido.method);
  const resultado = await servidor.fetch(new Request(`http://${pedido.headers.host}${pedido.url}`, {
    method: pedido.method,
    headers: pedido.headers,
    body: temCorpo ? Readable.toWeb(pedido) : undefined,
    duplex: 'half',
  }));
  resposta.writeHead(resultado.status, Object.fromEntries(resultado.headers));
  resposta.end(Buffer.from(await resultado.arrayBuffer()));
}).listen(8080, () => console.log('No ar: http://localhost:8080'));
