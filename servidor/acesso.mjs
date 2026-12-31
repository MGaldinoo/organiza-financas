// Cadastro, entrada, saída e reconhecimento de quem está usando.
//
// Cada conta tem um "dono": um código que marca tudo o que ela grava.
// É ele que impede uma pessoa de ver os lançamentos de outra.

import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { consultar } from './banco.mjs';

const DIAS_CONECTADO = 180;
const ERROS_POR_CONTA = 8;        // senhas erradas em 15 minutos
const CADASTROS_POR_REDE = 30;    // contas novas em 15 minutos, contra robôs

// Erro que pode ser mostrado para a pessoa
export class Recusa extends Error {
  constructor(mensagem, codigo = 400) {
    super(mensagem);
    this.codigo = codigo;
  }
}

// --- Senhas ---

const calcular = promisify(scrypt); // roda em segundo plano, sem travar o servidor
const resumir = (texto) => createHash('sha256').update(texto).digest('hex');

async function embaralharSenha(senha, sal = randomBytes(16).toString('hex')) {
  return `${sal}:${(await calcular(senha, sal, 64)).toString('hex')}`;
}

async function senhaConfere(senha, guardada) {
  const calculada = await embaralharSenha(senha, guardada.split(':')[0]);
  return timingSafeEqual(Buffer.from(resumir(calculada)), Buffer.from(resumir(guardada)));
}

// Usada quando o e-mail não existe, para a resposta demorar o mesmo tempo
const senhaFalsa = embaralharSenha('ninguem');

// --- Limites ---

async function conferirLimite(chave, maximo) {
  const [{ total }] = await consultar(
    `SELECT count(*) AS total FROM tentativas
     WHERE chave = $1 AND quando > now() - interval '15 minutes'`, [chave]);
  if (Number(total) >= maximo) throw new Recusa('Muitas tentativas. Espere 15 minutos e tente de novo.', 429);
}

const anotarTentativa = (chave) => consultar('INSERT INTO tentativas (chave) VALUES ($1)', [chave]);

// --- Cookies ---

function lerCookie(pedido, nome) {
  const partes = (pedido.headers.get('cookie') || '').split(/;\s*/);
  const achado = partes.find((parte) => parte.startsWith(`${nome}=`)) || '';
  const codigo = achado.slice(nome.length + 1);
  return /^[0-9a-f]{64}$/.test(codigo) ? codigo : '';
}

// HttpOnly: nenhum código da página consegue ler este cookie
const montarCookie = (codigo, segundos) =>
  `sessao=${codigo}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;

async function abrirSessao(usuarioId) {
  const codigo = randomBytes(32).toString('hex');
  await consultar(
    `INSERT INTO sessoes (codigo, usuario_id, expira_em)
     VALUES ($1, $2, now() + make_interval(days => ${DIAS_CONECTADO}))`, [resumir(codigo), usuarioId]);
  return montarCookie(codigo, DIAS_CONECTADO * 86400);
}

// --- O que a pessoa digitou ---

function lerEmailESenha({ email, senha }) {
  const limpo = String(email || '').trim().toLowerCase();
  if (limpo.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) throw new Recusa('Confira o e-mail.');
  if (typeof senha !== 'string' || senha.length < 8 || senha.length > 200) {
    throw new Recusa('A senha precisa de pelo menos 8 caracteres.');
  }
  return { email: limpo, senha };
}

// --- O que a tela pode pedir ---

// Só cria a conta. Para usar, a pessoa entra em seguida com o e-mail e a senha.
export async function cadastrar(corpo, pedido) {
  const nome = String(corpo.nome || '').trim();
  if (nome.length < 2 || nome.length > 40) throw new Recusa('Diga como quer ser chamado, com 2 a 40 letras.');
  const { email, senha } = lerEmailESenha(corpo);

  const rede = (pedido.headers.get('x-forwarded-for') || '').split(',').pop().trim();
  const chave = `cadastro:${resumir(rede)}`;
  await conferirLimite(chave, CADASTROS_POR_REDE);
  await anotarTentativa(chave);

  // Quem já usava o painel sem conta neste aparelho leva junto o que tinha anotado
  const aparelho = lerCookie(pedido, 'aparelho');
  const donoAntigo = aparelho ? resumir(aparelho) : '';

  const [novo] = await consultar(
    `INSERT INTO usuarios (nome, email, senha, dono)
     VALUES ($1, $2, $3, CASE
       WHEN EXISTS (SELECT 1 FROM lancamentos WHERE dono = $4 UNION ALL SELECT 1 FROM contas WHERE dono = $4)
         AND NOT EXISTS (SELECT 1 FROM usuarios WHERE dono = $4)
       THEN $4 ELSE $5 END)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [nome, email, await embaralharSenha(senha), donoAntigo, randomBytes(32).toString('hex')]);
  if (!novo) throw new Recusa('Já existe uma conta com esse e-mail. Toque em Entrar.', 409);

}

export async function entrar(corpo) {
  const { email, senha } = lerEmailESenha(corpo);
  const chave = `entrar:${resumir(email)}`;
  await conferirLimite(chave, ERROS_POR_CONTA);

  const [usuario] = await consultar('SELECT id, senha FROM usuarios WHERE email = $1', [email]);
  const confere = await senhaConfere(senha, usuario ? usuario.senha : await senhaFalsa);
  if (!usuario || !confere) {
    await anotarTentativa(chave);
    throw new Recusa('E-mail ou senha incorretos.', 401);
  }

  // Aproveita a visita para limpar o que já venceu
  await consultar(`DELETE FROM tentativas WHERE chave = $1 OR quando < now() - interval '1 day'`, [chave]);
  await consultar('DELETE FROM sessoes WHERE expira_em < now()');
  return abrirSessao(usuario.id);
}

export async function sair(pedido) {
  await consultar('DELETE FROM sessoes WHERE codigo = $1', [resumir(lerCookie(pedido, 'sessao'))]);
  return montarCookie('', 0);
}

// Devolve também de quem são os dados que esta pessoa vê: só os dela, ou os do casal
export async function quemEsta(pedido) {
  const codigo = lerCookie(pedido, 'sessao');
  const [usuario] = codigo
    ? await consultar(
      `SELECT u.nome, u.email, u.dono,
         (SELECT string_agg(p.dono, ',' ORDER BY p.id) FROM usuarios p WHERE p.id = u.id OR p.casal = u.casal) AS donos,
         (SELECT string_agg(p.nome, ' e ' ORDER BY p.id) FROM usuarios p WHERE p.id <> u.id AND p.casal = u.casal) AS par
       FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.codigo = $1 AND s.expira_em > now()`, [resumir(codigo)])
    : [];
  if (!usuario) throw new Recusa('Entre na sua conta.', 401);
  return { ...usuario, donos: usuario.donos.split(',') };
}
