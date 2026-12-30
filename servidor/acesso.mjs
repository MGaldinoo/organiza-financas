// Cadastro, entrada, saída e reconhecimento de quem está usando.

import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { consultar } from './banco.mjs';

const MAXIMO_DE_PESSOAS = 2;
const MAXIMO_DE_ERROS = 8;       // em 15 minutos
const DIAS_CONECTADO = 90;
const NOME_DO_COOKIE = 'organiza';

// Erro que pode ser mostrado para a pessoa
export class Recusa extends Error {
  constructor(mensagem, codigo = 400) {
    super(mensagem);
    this.codigo = codigo;
  }
}

const resumir = (texto) => createHash('sha256').update(texto).digest('hex');

function iguais(a, b) {
  return timingSafeEqual(Buffer.from(resumir(a)), Buffer.from(resumir(b)));
}

function embaralharSenha(senha, sal = randomBytes(16).toString('hex')) {
  return `${sal}:${scryptSync(senha, sal, 64).toString('hex')}`;
}

function senhaConfere(senha, guardada) {
  const [sal] = guardada.split(':');
  return iguais(embaralharSenha(senha, sal), guardada);
}

// Usada quando o nome não existe, para a resposta demorar o mesmo tempo
const SENHA_FALSA = embaralharSenha('ninguem');

async function conferirLimite(chave) {
  const [{ total }] = await consultar(
    `SELECT count(*) AS total FROM tentativas
     WHERE chave = $1 AND quando > now() - interval '15 minutes'`, [chave]);
  if (Number(total) >= MAXIMO_DE_ERROS) {
    throw new Recusa('Muitas tentativas. Espere 15 minutos e tente de novo.', 429);
  }
}

const anotarErro = (chave) => consultar('INSERT INTO tentativas (chave) VALUES ($1)', [chave]);

async function abrirSessao(usuarioId) {
  const codigo = randomBytes(32).toString('hex');
  await consultar(
    `INSERT INTO sessoes (codigo, usuario_id, expira_em)
     VALUES ($1, $2, now() + make_interval(days => ${DIAS_CONECTADO}))`,
    [resumir(codigo), usuarioId]);
  return montarCookie(codigo, DIAS_CONECTADO * 86400);
}

// HttpOnly: nenhum código da página consegue ler este cookie
const montarCookie = (valor, segundos) =>
  `${NOME_DO_COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;

function lerCookie(pedido) {
  const partes = (pedido.headers.get('cookie') || '').split(/;\s*/);
  const achado = partes.find((parte) => parte.startsWith(`${NOME_DO_COOKIE}=`));
  return achado ? achado.slice(NOME_DO_COOKIE.length + 1) : '';
}

function lerNomeESenha({ nome, senha }) {
  const nomeLimpo = String(nome || '').trim();
  if (nomeLimpo.length < 2 || nomeLimpo.length > 30) throw new Recusa('Use um nome de 2 a 30 letras.');
  if (typeof senha !== 'string' || senha.length < 8 || senha.length > 200) {
    throw new Recusa('A senha precisa de pelo menos 8 caracteres.');
  }
  return { nome: nomeLimpo, senha };
}

export async function cadastrar(corpo) {
  await conferirLimite('cadastro');

  if (!process.env.CONVITE || !iguais(String(corpo.convite || '').trim().toUpperCase(), process.env.CONVITE)) {
    await anotarErro('cadastro');
    throw new Recusa('Código de convite incorreto.', 403);
  }

  const { nome, senha } = lerNomeESenha(corpo);
  const [existente] = await consultar('SELECT id FROM usuarios WHERE lower(nome) = lower($1)', [nome]);
  if (existente) throw new Recusa('Já existe uma conta com esse nome. Use a opção Entrar.', 409);

  // Só grava se ainda houver vaga na casa
  const [novo] = await consultar(
    `INSERT INTO usuarios (nome, senha)
     SELECT $1, $2 WHERE (SELECT count(*) FROM usuarios) < ${MAXIMO_DE_PESSOAS}
     RETURNING id`, [nome, embaralharSenha(senha)]);
  if (!novo) throw new Recusa('As duas contas da casa já foram criadas.', 403);

  return abrirSessao(novo.id);
}

export async function entrar(corpo) {
  const { nome, senha } = lerNomeESenha(corpo);
  const chave = `entrar:${nome.toLowerCase()}`;
  await conferirLimite(chave);

  const [usuario] = await consultar('SELECT id, senha FROM usuarios WHERE lower(nome) = lower($1)', [nome]);
  const confere = senhaConfere(senha, usuario ? usuario.senha : SENHA_FALSA);
  if (!usuario || !confere) {
    await anotarErro(chave);
    throw new Recusa('Nome ou senha incorretos.', 401);
  }

  // Aproveita a visita para limpar o que já venceu
  await consultar(`DELETE FROM tentativas WHERE chave = $1 OR quando < now() - interval '1 day'`, [chave]);
  await consultar('DELETE FROM sessoes WHERE expira_em < now()');
  return abrirSessao(usuario.id);
}

export async function sair(pedido) {
  await consultar('DELETE FROM sessoes WHERE codigo = $1', [resumir(lerCookie(pedido))]);
  return montarCookie('', 0);
}

export async function quemEsta(pedido) {
  const codigo = lerCookie(pedido);
  if (!codigo) throw new Recusa('Entre na sua conta.', 401);

  const [usuario] = await consultar(
    `SELECT u.id, u.nome FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.codigo = $1 AND s.expira_em > now()`, [resumir(codigo)]);
  if (!usuario) throw new Recusa('Entre na sua conta.', 401);
  return { id: Number(usuario.id), nome: usuario.nome };
}
