// Contas com prazo: compras parceladas e contas de uma vez só (que têm 1 parcela).
//
// Uma compra é guardada junto com as contas, com quatro dados a mais:
//   total      quanto custou, em centavos
//   parcelas   em quantas vezes
//   inicio     mês da 1ª parcela ("2027-01")
//   jaPagas    quantas já estavam pagas quando a compra foi cadastrada
// O campo valor é o de cada parcela. A última leva os centavos que sobrarem.

import { somarMeses } from './apoio.js';

export const temPrazo = (conta) => Boolean(conta.parcelas);
export const ehParcelada = (conta) => conta.parcelas > 1;

export const dividir = (total, parcelas) => Math.floor(total / parcelas);

export const mesDaParcela = (compra, numero) => somarMeses(compra.inicio, numero - 1);

export const valorDaParcela = (compra, numero) =>
  numero === compra.parcelas ? compra.total - compra.valor * (compra.parcelas - 1) : compra.valor;

// Qual parcela cai neste mês. Fora do prazo da compra, devolve 0.
export function parcelaDoMes(compra, mes) {
  const [anoInicial, mesInicial] = compra.inicio.split('-').map(Number);
  const [ano, numeroDoMes] = mes.split('-').map(Number);
  const numero = (ano - anoInicial) * 12 + numeroDoMes - mesInicial + 1;
  return numero >= 1 && numero <= compra.parcelas ? numero : 0;
}

// O retrato da compra: o que já foi, o que falta e qual é a próxima
export function situacaoDaCompra(compra, lancamentos) {
  const pagas = new Set(lancamentos.filter((item) => item.contaId === compra.id).map((item) => item.parcela));
  const abertas = [];

  for (let numero = compra.jaPagas + 1; numero <= compra.parcelas; numero++) {
    if (!pagas.has(numero)) abertas.push(numero);
  }

  return {
    abertas,
    faltam: abertas.length,
    proxima: abertas[0],
    valorQueFalta: abertas.reduce((total, numero) => total + valorDaParcela(compra, numero), 0),
  };
}
