// Leitura e gravação dos lançamentos, das contas e dos ajustes.
// Todo comando filtra pelos donos: ninguém lê nem altera o que é de outro.
// Os donos são a própria pessoa e, na conta de casal, também o par dela.

import { Recusa } from './acesso.mjs';
import { consultar, lerJson } from './banco.mjs';

const TIPOS = ['gasto', 'entrada', 'guardar', 'retirar'];
const AJUSTES = ['custoDeVida', 'mesesDeProtecao', 'faturamento', 'imposto', 'custosFixos', 'salarioClt'];
const MAXIMO_POR_CONTA = 20_000; // lançamentos, para ninguém encher o banco
const VALOR_MAXIMO = 100_000_000_00; // cem milhões de reais, em centavos
const MAXIMO_DE_PARCELAS = 420; // 35 anos, o prazo de um financiamento de casa

const emLista = (donos) => `{${donos.join(',')}}`; // os códigos são hexadecimais

// Os ajustes da reserva são um só para o casal: os da conta mais antiga
export const lerTudo = (donos) => lerJson(`
  SELECT json_build_object(
    'contas', (SELECT coalesce(json_agg(json_build_object(
        'id', id, 'nome', nome, 'valor', valor, 'dia', dia, 'categoria', categoria,
        'total', total, 'parcelas', parcelas, 'inicio', inicio, 'jaPagas', ja_pagas, 'pagamento', pagamento) ORDER BY dia, nome), '[]') FROM contas WHERE dono = ANY($1::text[])),
    'lancamentos', (SELECT coalesce(json_agg(json_build_object(
        'id', id, 'tipo', tipo, 'nome', nome, 'valor', valor, 'data', to_char(data, 'YYYY-MM-DD'),
        'categoria', categoria, 'pagamento', pagamento, 'contaId', conta_id, 'parcela', parcela)
        ORDER BY data, criado_em), '[]') FROM lancamentos WHERE dono = ANY($1::text[])),
    'ajustes', (SELECT valores FROM ajustes WHERE dono = $2)
  )`, [emLista(donos), donos[0]]);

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

function conferirInteiro(numero, minimo, maximo, campo) {
  if (!Number.isInteger(numero) || numero < minimo || numero > maximo) throw new Recusa(`Confira o campo ${campo}.`);
  return numero;
}

// Os dados do prazo. A conta fixa não tem prazo, e a de uma vez só tem uma parcela.
function conferirPrazo(item) {
  const pagamento = item.pagamento ? conferirTexto(item.pagamento, 'pagamento', 20) : null;
  if (item.parcelas == null) return [null, null, null, null, pagamento];

  const parcelas = conferirInteiro(item.parcelas, 1, MAXIMO_DE_PARCELAS, 'parcelas');
  const total = conferirValor(item.total);
  if (Math.floor(total / parcelas) !== item.valor) throw new Recusa('O valor da parcela não bate com o total.');
  conferirData(`${item.inicio}-01`);

  return [
    total, parcelas, item.inicio, conferirInteiro(item.jaPagas, 0, parcelas, 'parcelas já pagas'),
    pagamento,
  ];
}

// --- O que a tela pode pedir ---
// Item novo fica com quem criou. Item que já existe continua do mesmo dono, mesmo se o par alterar.

const OPERACOES = {
  async 'salvar-lancamento'({ item }, { dono, donos }) {
    if (!TIPOS.includes(item?.tipo)) throw new Recusa('Tipo de lançamento desconhecido.');

    const [{ total }] = await consultar('SELECT count(*) AS total FROM lancamentos WHERE dono = $1', [dono]);
    if (Number(total) >= MAXIMO_POR_CONTA) throw new Recusa('Limite de lançamentos atingido.');

    await consultar(
      `INSERT INTO lancamentos (dono, id, tipo, nome, valor, data, categoria, pagamento, conta_id, parcela)
       VALUES (coalesce((SELECT dono FROM lancamentos WHERE id = $2 AND dono = ANY($11::text[]) LIMIT 1), $1),
         $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (dono, id) DO UPDATE SET
         tipo = excluded.tipo, nome = excluded.nome, valor = excluded.valor, data = excluded.data,
         categoria = excluded.categoria, pagamento = excluded.pagamento,
         conta_id = excluded.conta_id, parcela = excluded.parcela`,
      [
        dono, conferirTexto(item.id, 'código', 40), item.tipo, conferirTexto(item.nome, 'descrição'),
        conferirValor(item.valor), conferirData(item.data), conferirTexto(item.categoria, 'categoria', 40),
        conferirTexto(item.pagamento, 'pagamento', 20),
        item.contaId ? conferirTexto(item.contaId, 'conta', 40) : null,
        item.parcela == null ? null : conferirInteiro(item.parcela, 1, MAXIMO_DE_PARCELAS, 'parcela'),
        emLista(donos),
      ]);
  },

  'excluir-lancamento': ({ id }, { donos }) =>
    consultar('DELETE FROM lancamentos WHERE dono = ANY($1::text[]) AND id = $2', [emLista(donos), id]),

  async 'salvar-conta'({ item }, { dono, donos }) {
    if (!Number.isInteger(item?.dia) || item.dia < 1 || item.dia > 31) throw new Recusa('Use um dia de 1 a 31.');

    await consultar(
      `INSERT INTO contas (dono, id, nome, valor, dia, categoria, total, parcelas, inicio, ja_pagas, pagamento)
       VALUES (coalesce((SELECT dono FROM contas WHERE id = $2 AND dono = ANY($12::text[]) LIMIT 1), $1),
         $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (dono, id) DO UPDATE SET
         nome = excluded.nome, valor = excluded.valor, dia = excluded.dia, categoria = excluded.categoria,
         total = excluded.total, parcelas = excluded.parcelas, inicio = excluded.inicio,
         ja_pagas = excluded.ja_pagas, pagamento = excluded.pagamento`,
      [
        dono, conferirTexto(item.id, 'código', 40), conferirTexto(item.nome, 'conta'),
        conferirValor(item.valor), item.dia, conferirTexto(item.categoria, 'categoria', 40),
        ...conferirPrazo(item),
        emLista(donos),
      ]);
  },

  'excluir-conta': ({ id }, { donos }) =>
    consultar('DELETE FROM contas WHERE dono = ANY($1::text[]) AND id = $2', [emLista(donos), id]),

  async 'salvar-ajustes'({ item }, { donos }) {
    const valores = {};
    for (const nome of AJUSTES) {
      const numero = Number(item?.[nome]);
      if (!Number.isFinite(numero) || numero < 0 || numero > VALOR_MAXIMO) throw new Recusa('Confira os números da reserva.');
      valores[nome] = numero;
    }
    await consultar(
      `INSERT INTO ajustes (dono, valores) VALUES ($1, $2::jsonb)
       ON CONFLICT (dono) DO UPDATE SET valores = excluded.valores`, [donos[0], JSON.stringify(valores)]);
  },
};

export async function executar(operacao, pessoa) {
  if (!Object.hasOwn(OPERACOES, operacao?.acao)) throw new Recusa('Pedido desconhecido.');
  await OPERACOES[operacao.acao](operacao, pessoa);
}
