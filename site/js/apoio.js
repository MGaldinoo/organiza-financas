// Listas fixas e pequenas funções usadas em todo o site.
//
// Todo dinheiro é guardado em centavos (R$ 25,00 = 2500).
// Assim as somas não sofrem com arredondamento.


// --- Listas ---

// "Outros" fica sempre no fim. A pessoa também pode criar as próprias.
export const CATEGORIAS = [
  'Mercado', 'Moradia', 'Energia', 'Água e gás', 'Internet', 'Celular', 'Transporte', 'Saúde',
  'Comer fora', 'Lazer', 'Roupas', 'Casa e eletro', 'Educação', 'Trabalho', 'Imprevistos', 'Outros',
];
export const CATEGORIAS_DE_ENTRADA = ['Salário', 'Serviço extra', 'Outras entradas'];
export const PAGAMENTOS = ['Pix', 'Crédito', 'Débito', 'Dinheiro', 'Boleto'];
export const TELAS = ['inicio', 'gastos', 'contas', 'reserva'];

// Desenho de cada ícone, em uma grade de 24 por 24
export const ICONES = {
  'Mercado': 'M3 4h2l2.4 11h10l2-8H6M9 20h.01M16 20h.01',
  'Moradia': 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  'Transporte': 'M4 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3 20h11M6 8h5M13 11h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3',
  'Celular e internet': 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1M11 18h2',
  'Celular': 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1M11 18h2',
  'Internet': 'M3 9a13 13 0 0 1 18 0M6 12.5a8.5 8.5 0 0 1 12 0M9 16a4.5 4.5 0 0 1 6 0M12 19.5h.01',
  'Energia': 'M13 3L5 14h6l-1 7 8-11h-6z',
  'Água e gás': 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11',
  'Casa e eletro': 'M3 5h18v12H3zM8 21h8',
  'Educação': 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2v14',
  'Imprevistos': 'M12 4l9 16H3zM12 10v4M12 17h.01',
  'Comer fora': 'M6 3v6a2 2 0 0 0 4 0V3M8 11v10M17 21V3c-2 1-3 4-3 7v3h3',
  'Saúde': 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  'Lazer': 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v10',
  'Roupas': 'M8 4l-5 4 2 3 2-1v10h10V10l2 1 2-3-5-4a4 4 0 0 1-8 0',
  'Trabalho': 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  'Reserva': 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
  'Entrada': 'M12 4v15M6 13l6 6 6-6',
  'Outros': 'M6 12h.01M12 12h.01M18 12h.01',
};


// --- Página ---

export const elemento = (id) => document.getElementById(id);

export const criarId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const somar = (itens) => itens.reduce((total, item) => total + item.valor, 0);

export const doisDigitos = (numero) => String(numero).padStart(2, '0');

// Impede que um texto digitado vire código dentro da página
export const limparTexto = (texto) =>
  String(texto).replace(/[&<>"']/g, (letra) => `&#${letra.charCodeAt(0)};`);

export const montarOpcoes = (lista, opcaoGeral) => {
  const primeira = opcaoGeral ? `<option value="">${opcaoGeral}</option>` : '';
  return primeira + lista.map((item) => `<option>${limparTexto(item)}</option>`).join('');
};

// --- Dinheiro ---

// 2500 vira "R$ 25,00"
export const emReais = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// 2500 vira "25,00", para preencher campos
export const semCifrao = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

// 229210 vira o número grande da tela, com os centavos pequenos no alto
export const numeroGrande = (centavos) => {
  const [reais, resto] = semCifrao(Math.abs(centavos)).split(',');
  return `${centavos < 0 ? '−' : ''}${reais}<sup>,${resto}</sup>`;
};

// 580000 vira "5,8 mil", para caber no gráfico
export const resumido = (centavos) => {
  if (centavos < 100000) return String(Math.round(centavos / 100));
  return (centavos / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
};

// Aceita "60", "25,90", "25.90" e "1.250,30". Devolve centavos.
export function lerDinheiro(texto) {
  let limpo = String(texto).replace(/[^\d.,]/g, '');

  if (limpo.includes(',')) {
    limpo = limpo.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
    limpo = limpo.replace(/\./g, '');
  }

  const centavos = Math.round(parseFloat(limpo) * 100);
  return centavos > 0 ? centavos : 0;
}

// --- Datas ("2026-12-29") e meses ("2026-12") ---

export const dataParaTexto = (data) =>
  `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;

export const textoParaData = (texto) => {
  const [ano, mes, dia = 1] = texto.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
};

export const hoje = () => dataParaTexto(new Date());
export const mesDeHoje = () => hoje().slice(0, 7);
export const diaDaData = (data) => Number(data.slice(8));

export const somarMeses = (mes, quantidade) => {
  const data = textoParaData(mes);
  data.setMonth(data.getMonth() + quantidade);
  return dataParaTexto(data).slice(0, 7);
};

export const diasNoMes = (mes) => {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(ano, numero, 0).getDate();
};

export const nomeDoMes = (mes) => textoParaData(mes).toLocaleDateString('pt-BR', { month: 'long' });

export const mesCurto = (mes) =>
  textoParaData(mes).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');

export const dataPorExtenso = (data) =>
  textoParaData(data).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
