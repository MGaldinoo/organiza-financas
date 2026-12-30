// Leitura da frase rápida.
//
// Transforma "gasolina 60 pix" em um lançamento completo, e também lê o texto
// de um comprovante compartilhado. É a mesma leitura que o WhatsApp vai usar.

import { criarId, hoje, lerDinheiro } from './apoio.js';

// Palavras que denunciam a categoria. A primeira que combinar vence.
const PISTAS_DE_CATEGORIA = [
  ['Transporte', /gasolina|combust|posto|uber|99 ?(?:pop|app)|[oô]nibus|moto|oficina|estaciona/],
  ['Celular e internet', /recarga|celular|internet|chip|wi-?fi/],
  ['Mercado', /mercado|feira|a[cç]ougue|padaria|p[aã]o|compra do m[eê]s/],
  ['Moradia', /aluguel|luz|energia|[aá]gua|g[aá]s|condom/],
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

function descobrirCategoria(frase, tipo) {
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
