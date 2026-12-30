// Leitura e gravação dos lançamentos, das contas e dos ajustes.
// Todo comando filtra pelo aparelho: ninguém lê nem altera o que é de outro.

import { Recusa } from './acesso.mjs';
import { consultar, lerJson } from './banco.mjs';

const TIPOS = ['gasto', 'entrada', 'guardar', 'retirar'];
const AJUSTES = ['custoDeVida', 'mesesDeProtecao', 'faturamento', 'imposto', 'custosFixos', 'salarioClt'];
const MAXIMO_POR_APARELHO = 20_000; // lançamentos, para ninguém encher o banco
const VALOR_MAXIMO = 100_000_000_00; // cem milhões de reais, em centavos

export const lerTudo = (aparelho) => lerJson(`
  SELECT json_build_object(
    'contas', (SELECT coalesce(json_agg(json_build_object(
        'id', id, 'nome', nome, 'valor', valor, 'dia', dia, 'categoria', categoria) ORDER BY dia, nome), '[]') FROM contas WHERE aparelho = $1),
    'lancamentos', (SELECT coalesce(json_agg(json_build_object(
        'id', id, 'tipo', tipo, 'nome', nome, 'valor', valor, 'data', to_char(data, 'YYYY-MM-DD'),
        'categoria', categoria, 'pagamento', pagamento, 'contaId', conta_id)
        ORDER BY data, criado_em), '[]') FROM lancamentos WHERE aparelho = $1),
    'ajustes', (SELECT valores FROM ajustes WHERE aparelho = $1)
  )`, [aparelho]);

// --- Conferência do que chega. O servidor nunca confia no navegador. ---

function conferirTexto(texto, campo, maximo = 120) {
  const limpo = String(texto ?? '').trim();
  if (!limpo || limpo.length > maximo) throw new Recusa(`Confira o campo ${campo}.`);
  return limpo;
}

function conferirValor(valor) {
  if (!Number.isInteger(valor) || valor <= 0 || valor > VALOR_MAXIMO) throw new Recusa('Confira o valor.');
  return valor;
}

function conferirData(data) {
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(data)
    && new Date(`${data}T00:00:00Z`).toJSON()?.slice(0, 10) === data;
  if (!valida) throw new Recusa('Confira a data.');
  return data;
}

// --- O que a tela pode pedir ---

const OPERACOES = {
  async 'salvar-lancamento'({ item }, aparelho) {
    if (!TIPOS.includes(item?.tipo)) throw new Recusa('Tipo de lançamento desconhecido.');

    const [{ total }] = await consultar('SELECT count(*) AS total FROM lancamentos WHERE aparelho = $1', [aparelho]);
    if (Number(total) >= MAXIMO_POR_APARELHO) throw new Recusa('Limite de lançamentos atingido.');

    await consultar(
      `INSERT INTO lancamentos (aparelho, id, tipo, nome, valor, data, categoria, pagamento, conta_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (aparelho, id) DO UPDATE SET
         tipo = excluded.tipo, nome = excluded.nome, valor = excluded.valor, data = excluded.data,
         categoria = excluded.categoria, pagamento = excluded.pagamento,
         conta_id = excluded.conta_id`,
      [
        aparelho, conferirTexto(item.id, 'código', 40), item.tipo, conferirTexto(item.nome, 'descrição'),
        conferirValor(item.valor), conferirData(item.data), conferirTexto(item.categoria, 'categoria', 40),
        conferirTexto(item.pagamento, 'pagamento', 20),
        item.contaId ? conferirTexto(item.contaId, 'conta', 40) : null,
      ]);
  },

  'excluir-lancamento': ({ id }, aparelho) =>
    consultar('DELETE FROM lancamentos WHERE aparelho = $1 AND id = $2', [aparelho, id]),

  async 'salvar-conta'({ item }, aparelho) {
    if (!Number.isInteger(item?.dia) || item.dia < 1 || item.dia > 31) throw new Recusa('Use um dia de 1 a 31.');

    await consultar(
      `INSERT INTO contas (aparelho, id, nome, valor, dia, categoria) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (aparelho, id) DO UPDATE SET
         nome = excluded.nome, valor = excluded.valor, dia = excluded.dia, categoria = excluded.categoria`,
      [
        aparelho, conferirTexto(item.id, 'código', 40), conferirTexto(item.nome, 'conta'),
        conferirValor(item.valor), item.dia, conferirTexto(item.categoria, 'categoria', 40),
      ]);
  },

  'excluir-conta': ({ id }, aparelho) =>
    consultar('DELETE FROM contas WHERE aparelho = $1 AND id = $2', [aparelho, id]),

  async 'salvar-ajustes'({ item }, aparelho) {
    const valores = {};
    for (const nome of AJUSTES) {
      const numero = Number(item?.[nome]);
      if (!Number.isFinite(numero) || numero < 0 || numero > VALOR_MAXIMO) throw new Recusa('Confira os números da reserva.');
      valores[nome] = numero;
    }
    await consultar(
      `INSERT INTO ajustes (aparelho, valores) VALUES ($1, $2::jsonb)
       ON CONFLICT (aparelho) DO UPDATE SET valores = excluded.valores`, [aparelho, JSON.stringify(valores)]);
  },
};

export async function executar(operacao, aparelho) {
  if (!Object.hasOwn(OPERACOES, operacao?.acao)) throw new Recusa('Pedido desconhecido.');
  await OPERACOES[operacao.acao](operacao, aparelho);
}
