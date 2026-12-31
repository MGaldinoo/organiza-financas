// ============================================================
// ORGANIZA FINANÇAS: servidor
//
// Roda no Neon Functions. Entrega o site e responde em /api.
// ============================================================

import { readFile } from 'node:fs/promises';
import { cadastrar, entrar, quemEsta, Recusa, sair } from './acesso.mjs';
import { executar, lerTudo } from './financas.mjs';

const TAMANHO_MAXIMO = 20_000; // letras por pedido

// Só estes arquivos podem ser entregues. Qualquer outro endereço dá "não encontrado".
const ARQUIVOS = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/css/estilo.css': ['css/estilo.css', 'text/css; charset=utf-8'],
  '/js/apoio.js': ['js/apoio.js', 'text/javascript; charset=utf-8'],
  '/js/frase.js': ['js/frase.js', 'text/javascript; charset=utf-8'],
  '/js/parcelas.js': ['js/parcelas.js', 'text/javascript; charset=utf-8'],
  '/js/telas.js': ['js/telas.js', 'text/javascript; charset=utf-8'],
  '/js/app.js': ['js/app.js', 'text/javascript; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/manifest.json': ['manifest.json', 'application/manifest+json; charset=utf-8'],
  '/icone-180.png': ['icone-180.png', 'image/png'],
  '/logo.webp': ['logo.webp', 'image/webp'],
};

// Preenchida ao compactar. A tela compara com a dela e se atualiza quando muda.
const VERSAO = process.env.VERSAO_DO_SITE || '';

const PROTECAO = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; '),
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex', // fora do Google
};

function responder(conteudo, codigo = 200, cookie = '') {
  const cabecalhos = { ...PROTECAO, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (cookie) cabecalhos['Set-Cookie'] = cookie;
  return new Response(JSON.stringify(conteudo), { status: codigo, headers: cabecalhos });
}

async function entregarArquivo(caminho) {
  if (!Object.hasOwn(ARQUIVOS, caminho)) return new Response('Não encontrado', { status: 404, headers: PROTECAO });

  const [arquivo, tipo] = ARQUIVOS[caminho];
  const conteudo = await readFile(new URL(`./site/${arquivo}`, import.meta.url));
  return new Response(conteudo, { headers: { ...PROTECAO, 'Content-Type': tipo, 'Cache-Control': tipo.startsWith('image/') ? 'max-age=86400' : 'no-store' } });
}

// Lê o corpo e recusa pedidos disparados por outros sites
async function lerCorpo(pedido) {
  const origem = pedido.headers.get('sec-fetch-site');
  const formato = pedido.headers.get('content-type') || '';
  if ((origem && origem !== 'same-origin') || !formato.startsWith('application/json')) {
    throw new Recusa('Pedido recusado.', 403);
  }

  const texto = await pedido.text();
  if (texto.length > TAMANHO_MAXIMO) throw new Recusa('Pedido grande demais.', 413);
  try {
    return JSON.parse(texto) || {};
  } catch {
    throw new Recusa('Pedido inválido.');
  }
}

const ROTAS = {
  'POST /api/cadastrar': async (pedido) => {
    await cadastrar(await lerCorpo(pedido), pedido);
    return responder({ ok: true });
  },

  'POST /api/entrar': async (pedido) => responder({ ok: true }, 200, await entrar(await lerCorpo(pedido))),

  'POST /api/sair': async (pedido) => {
    await lerCorpo(pedido); // recusa pedidos vindos de outros sites
    return responder({ ok: true }, 200, await sair(pedido));
  },

  'GET /api/dados': async (pedido) => {
    const { nome, email, par, donos } = await quemEsta(pedido);
    return responder({ versao: VERSAO, usuario: { nome, email, par }, ...(await lerTudo(donos)) });
  },

  'POST /api/operacao': async (pedido) => {
    const pessoa = await quemEsta(pedido);
    await executar(await lerCorpo(pedido), pessoa);
    return responder({ ok: true });
  },

  'GET /api/saude': async () => responder({ ok: true }),
};

async function atender(pedido) {
  const { pathname } = new URL(pedido.url);
  const rota = ROTAS[`${pedido.method} ${pathname}`];

  try {
    if (rota) return await rota(pedido);
    if (pathname.startsWith('/api/')) return responder({ erro: 'Não encontrado.' }, 404);

    // Endereço da primeira versão do aplicativo: leva para o de agora
    if (pathname.startsWith('/casa/')) return new Response(null, { status: 302, headers: { ...PROTECAO, Location: '/' } });

    return await entregarArquivo(pathname);
  } catch (erro) {
    if (erro instanceof Recusa) return responder({ erro: erro.message }, erro.codigo);
    console.error(erro); // o detalhe fica só no registro do servidor
    return responder({ erro: 'Algo deu errado no servidor. Tente de novo.' }, 500);
  }
}

export default { fetch: atender };
