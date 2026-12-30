// Leitura da frase rápida.
//
// Transforma "gasolina 60 pix" em um lançamento completo, e também lê o texto
// de um comprovante compartilhado. É a mesma leitura que o WhatsApp vai usar.

import { criarId, hoje, lerDinheiro } from './apoio.js';
import { dividir } from './parcelas.js';

// Palavras que denunciam a categoria. A primeira que combinar vence.
const PISTAS_DE_CATEGORIA = [
  ['Transporte', /gasolina|combust|posto|uber|99 ?(?:pop|app)|[oô]nibus|moto|oficina|estaciona/],
  ['Internet', /internet|wi-?fi|banda larga/],
  ['Celular', /recarga|celular|chip/],
  ['Energia', /\bluz\b|energia/],
  ['Água e gás', /[aá]gua|\bg[aá]s\b|botij[aã]o/],
  ['Casa e eletro', /televis|\btv\b|geladeira|fog[aã]o|sof[aá]|m[oó]ve[il]|m[aá]quina de lavar|micro-?ondas/],
  ['Educação', /escola|faculdade|curso|livro/],
  ['Imprevistos', /imprevist/],
  ['Mercado', /mercado|feira|a[cç]ougue|padaria|p[aã]o|compra do m[eê]s/],
  ['Moradia', /aluguel|condom|iptu/],
  ['Comer fora', /pizza|lanche|ifood|almo[cç]o|jantar|restaurante|hamb|a[cç]a[ií]/],
  ['Saúde', /farm[aá]cia|rem[eé]dio|m[eé]dic|dentista|consulta/],
  ['Lazer', /cinema|netflix|spotify|jogo|passeio|bar\b/],
  ['Roupas', /roupa|t[eê]nis|camisa|cal[cç]a|sapato/],
];

function descobrirTipo(frase) {
  if (/\b(guardei|guardar|reserva)/.test(frase)) return 'guardar';
  if (/\b(retirei|tirei)/.test(frase)) return 'retirar';
  if (/\b(recebi|sal[aá]rio|entrou|ganhei)/.test(frase)) return 'entrada';
  return 'gasto';
}

function descobrirPagamento(frase) {
  if (/d[eé]bito/.test(frase)) return 'Débito';
  if (/cr[eé]dito|cart[aã]o/.test(frase)) return 'Crédito';
  if (/dinheiro/.test(frase)) return 'Dinheiro';
  if (/boleto/.test(frase)) return 'Boleto';
  return 'Pix';
}

export function descobrirCategoria(frase, tipo) {
  if (tipo === 'entrada') return /sal[aá]rio/.test(frase) ? 'Salário' : 'Outras entradas';
  if (tipo !== 'gasto') return 'Reserva';

  const pista = PISTAS_DE_CATEGORIA.find(([, palavras]) => palavras.test(frase));
  return pista ? pista[0] : 'Outros';
}

// Tira o valor, o pagamento e as palavras soltas. O que sobra é o nome.
function descobrirNome(frase, trechoDoValor, tipo) {
  const pagamento = /(^|\s)(?:(?:no|na|com|de|em)\s+)?(?:cart[aã]o(?: de)?(?:\s+(?:cr[eé]dito|d[eé]bito))?|cr[eé]dito|d[eé]bito|pix|dinheiro|boleto)(?=\s|$)/gi;

  const nome = frase
    .replace(trechoDoValor, ' ')
    .replace(pagamento, ' ')
    .replace(/^\s*(gastei|paguei|recebi|comprei|guardei|tirei|retirei)\b/i, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(de|com|no|na|em|o|a)\s+/i, '')
    .replace(/\s+(de|com|no|na|em)$/i, '');

  const nomePadrao = { guardar: 'Guardado', retirar: 'Retirada', entrada: 'Entrada', gasto: 'Gasto' };
  return nome ? nome[0].toUpperCase() + nome.slice(1) : nomePadrao[tipo];
}

// Um comprovante vem com várias linhas. O nome útil é o de quem recebeu.
function nomeDoComprovante(texto) {
  const recebedor = texto.match(/(?:destinat[aá]rio|recebedor|favorecido|para|quem recebeu)\s*:?\s*\n?\s*(?:nome\s*:?\s*)?([^\n]{2,60})/i);
  return recebedor ? recebedor[1].trim() : 'Comprovante';
}

export function lerFrase(frase) {
  // Primeiro procura "R$ 60" ou "60 reais". Se não achar, usa o último número.
  const comMoeda = frase.match(/r\$\s*(\d[\d.,]*)|(\d[\d.,]*)\s*(?:reais|real|conto)/i);
  const numeros = frase.match(/\d[\d.,]*/g);
  if (!numeros) return null;

  const trechoDoValor = comMoeda ? comMoeda[0] : numeros[numeros.length - 1];
  const valor = lerDinheiro(comMoeda ? comMoeda[1] || comMoeda[2] : trechoDoValor);
  if (!valor) return null;

  const minuscula = frase.toLowerCase();
  const ehComprovante = frase.includes('\n') || frase.length > 80;
  const tipo = ehComprovante ? 'gasto' : descobrirTipo(minuscula);

  return {
    id: criarId(),
    tipo,
    valor,
    nome: ehComprovante ? nomeDoComprovante(frase) : descobrirNome(frase, trechoDoValor, tipo),
    categoria: descobrirCategoria(minuscula, tipo),
    pagamento: descobrirPagamento(minuscula),
    data: hoje(),
  };
}

// --- Compra parcelada: "televisão 2300 em 10x dia 5" ---

// Aceita "10x", "10 vezes" e "10 parcelas". Em "2x lanche 30" o x só conta lanches.
const VEZES = /(?:\b(?:parcelad[oa]|dividid[oa])\s+)?(?:\bem\s+)?\b(\d{1,3})\s*(?:vezes|parcelas?|x(?![\p{L}\d-])(?!\s+(?!(?:de|no|na|sem|com|dia|vence|cart|cr[eé]d|r\$))\p{L}))/iu;
const DIA_DO_VENCIMENTO = /\b(?:(?:com\s+)?vencimento|vence(?:ndo)?|todo|sempre)?\s*(?:no\s+)?dia\s+(\d{1,2})\b(?:\s+de\s+cada\s+m[eê]s)?/i;

export function lerCompraParcelada(frase) {
  const vezes = frase.match(VEZES);
  const parcelas = vezes ? Number(vezes[1]) : 0;
  if (parcelas < 2 || frase.includes('\n')) return null;

  // O número colado nas vezes é o da parcela: "10x de 230"
  const depois = frase.slice(vezes.index + vezes[0].length);
  const daParcela = depois.match(/^\s*(?:de\s+)?(?:r\$\s*)?(\d[\d.,]*)/i);
  const dia = frase.match(DIA_DO_VENCIMENTO);

  const resto = (frase.slice(0, vezes.index) + ' ' + (daParcela ? depois.slice(daParcela[0].length) : depois))
    .replace(DIA_DO_VENCIMENTO, ' ')
    .replace(/\b(?:sem|com)\s+juros\b|\breais\b|\b(?:(?:no|pelo)\s+)?valor(?:\s+total)?\s+de\b/gi, ' ');
  const doTotal = resto.match(/r\$\s*\d[\d.,]*/i) || resto.match(/\d[\d.,]*(?!.*\d)/);

  const valor = daParcela ? lerDinheiro(daParcela[1]) : 0;
  let total = doTotal ? lerDinheiro(doTotal[0]) : 0;
  // Com juros, o que vale é a parcela vezes a quantidade
  if (valor && dividir(total, parcelas) !== valor) total = valor * parcelas;

  const minuscula = frase.toLowerCase();
  const nome = descobrirNome(resto, doTotal ? doTotal[0] : '', 'gasto');
  let pagamento = descobrirPagamento(minuscula);
  if (pagamento === 'Pix' && !/\bpix\b/.test(minuscula)) pagamento = /carn[eê]/.test(minuscula) ? 'Boleto' : 'Crédito';

  return {
    nome: nome === 'Gasto' ? '' : nome,
    total,
    parcelas,
    dia: dia ? Number(dia[1]) : 0,
    categoria: descobrirCategoria(minuscula, 'gasto'),
    pagamento,
  };
}
