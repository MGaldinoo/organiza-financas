// Quem pode abrir o painel.
//
// Não existe login: o painel abre direto por um endereço particular, /casa/CHAVE/.
// O aplicativo já vem com esse endereço. Quem não tem a chave não vê nada.

import { createHash, timingSafeEqual } from 'node:crypto';

const NOME_DO_COOKIE = 'organiza';
const UM_ANO = 365 * 86400;

// Erro que pode ser mostrado para a pessoa
export class Recusa extends Error {
  constructor(mensagem, codigo = 400) {
    super(mensagem);
    this.codigo = codigo;
  }
}

const resumir = (texto) => createHash('sha256').update(texto).digest();

// Compara sem dar pista de quantas letras acertou
export const chaveConfere = (chave) =>
  Boolean(process.env.CHAVE) && timingSafeEqual(resumir(chave), resumir(process.env.CHAVE));

// O aparelho guarda a chave neste cookie. HttpOnly: nenhum código da página consegue ler.
export const cookieDoAparelho = () =>
  `${NOME_DO_COOKIE}=${process.env.CHAVE}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${UM_ANO}`;

export function exigirChave(pedido) {
  const partes = (pedido.headers.get('cookie') || '').split(/;\s*/);
  const achado = partes.find((parte) => parte.startsWith(`${NOME_DO_COOKIE}=`)) || '';
  if (!chaveConfere(achado.slice(NOME_DO_COOKIE.length + 1))) throw new Recusa('Painel particular.', 401);
}
