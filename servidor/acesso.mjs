// De quem são os dados.
//
// Não existe login. Na primeira visita, cada aparelho ganha sozinho um código secreto,
// guardado em um cookie. Tudo o que ele grava fica ligado a esse código:
// um aparelho nunca enxerga os lançamentos de outro.

import { createHash, randomBytes } from 'node:crypto';

const NOME_DO_COOKIE = 'aparelho';
const UM_ANO = 365 * 86400;

// Erro que pode ser mostrado para a pessoa
export class Recusa extends Error {
  constructor(mensagem, codigo = 400) {
    super(mensagem);
    this.codigo = codigo;
  }
}

function lerCodigo(pedido) {
  const partes = (pedido.headers.get('cookie') || '').split(/;\s*/);
  const achado = partes.find((parte) => parte.startsWith(`${NOME_DO_COOKIE}=`)) || '';
  const codigo = achado.slice(NOME_DO_COOKIE.length + 1);
  return /^[0-9a-f]{64}$/.test(codigo) ? codigo : '';
}

// O banco só conhece o código embaralhado. Quem visse o banco não conseguiria entrar.
const embaralhar = (codigo) => createHash('sha256').update(codigo).digest('hex');

// Reconhece o aparelho ou, na primeira visita, cria um código novo para ele.
// HttpOnly: nenhum código da página consegue ler este cookie.
export function receberAparelho(pedido) {
  const codigo = lerCodigo(pedido) || randomBytes(32).toString('hex');
  return {
    aparelho: embaralhar(codigo),
    cookie: `${NOME_DO_COOKIE}=${codigo}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${UM_ANO}`,
  };
}

export function exigirAparelho(pedido) {
  const codigo = lerCodigo(pedido);
  if (!codigo) throw new Recusa('Feche e abra o painel de novo.', 401);
  return embaralhar(codigo);
}
