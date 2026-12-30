// Desenho das telas. Aqui nada é gravado: só se lê os dados e se monta o HTML.

import {
  dataPorExtenso, diaDaData, diasNoMes, doisDigitos, elemento, emReais, hoje, ICONES, limparTexto,
  mesCurto, mesDeHoje, nomeDoMes, numeroGrande, resumido, somar, somarMeses, TELAS, textoParaData,
} from './apoio.js';

// O que está na tela agora. O app.js muda estes valores e manda desenhar.
export const estado = {
  dados: null,
  mes: mesDeHoje(),
  tela: 'inicio',
};


// --- Consultas ---

const lancamentosDoMes = (mes, tipo) =>
  estado.dados.lancamentos.filter((item) => item.data.startsWith(mes) && (!tipo || item.tipo === tipo));

const totalDoMes = (mes, tipo) => somar(lancamentosDoMes(mes, tipo));

// Do mais novo para o mais antigo. No mesmo dia, o último anotado vem antes.
const maisRecentesPrimeiro = (itens) => [...itens].reverse().sort((a, b) => b.data.localeCompare(a.data));

const contasPorVencimento = () => [...estado.dados.contas].sort((a, b) => a.dia - b.dia);

export const pagamentoDaConta = (conta, mes) =>
  estado.dados.lancamentos.find((item) => item.contaId === conta.id && item.data.startsWith(mes));

// Conta que vence dia 31 cai no último dia dos meses mais curtos
export const vencimento = (conta, mes) => `${mes}-${doisDigitos(Math.min(conta.dia, diasNoMes(mes)))}`;

const nomeDaPessoa = (id) => estado.dados.pessoas.find((pessoa) => pessoa.id === id)?.nome || '';

function salarioPossivelComoPj() {
  // Entram 11 meses de faturamento, porque um é de descanso.
  // Saem 12 salários, mais o 13º, mais um terço de férias.
  const { faturamento, imposto, custosFixos } = estado.dados.ajustes;
  const depoisDoImposto = faturamento * (1 - imposto / 100);
  return (depoisDoImposto * 11 - custosFixos * 12) / (12 + 1 + 1 / 3);
}

const totalDaReserva = () => estado.dados.lancamentos.reduce((total, { tipo, valor }) => {
  if (tipo === 'guardar') return total + valor;
  if (tipo === 'retirar') return total - valor;
  return total;
}, 0);


// --- Pedaços que se repetem ---

const mensagemVazia = (texto) => `<li class="suave">${texto}</li>`;

const porcentagem = (parte, todo) => (todo ? Math.max(0, Math.min(100, (parte / todo) * 100)) : 0);

function montarIcone(item) {
  const desenho = item.tipo === 'entrada' ? ICONES.Entrada : ICONES[item.categoria] || ICONES.Outros;
  return `<span class="icone"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${desenho}"/></svg></span>`;
}

// Uma linha de lançamento. O detalhe é o texto pequeno embaixo do nome.
function montarLancamento(item, detalhe) {
  const sinal = { entrada: '+ ', gasto: '− ', guardar: '', retirar: '' }[item.tipo];

  return `
    <li>
      <button class="lancamento" type="button" data-acao="editar-lancamento" data-id="${limparTexto(item.id)}">
        ${montarIcone(item)}
        <span>
          <span class="lancamento__nome">${limparTexto(item.nome)}</span>
          <small>${limparTexto(detalhe)}</small>
        </span>
        <span class="valor ${item.tipo === 'entrada' ? 'valor--entrada' : ''}">${sinal}${emReais(item.valor)}</span>
      </button>
    </li>`;
}

function nomeDaOrigem(item) {
  if (item.tipo === 'guardar') return 'Reserva';
  if (item.tipo === 'retirar') return 'Saiu da reserva';
  return item.categoria;
}

function textoDoVencimento(conta) {
  const data = vencimento(conta, estado.mes);
  if (data === hoje()) return 'Vence hoje';
  return `${data < hoje() ? 'Venceu' : 'Vence'} dia ${diaDaData(data)}`;
}

const estaVencida = (conta) => vencimento(conta, estado.mes) < hoje();


// --- Topo e menu ---

function desenharTopo() {
  const { nome } = estado.dados.usuario;
  elemento('mes-atual').textContent = `${mesCurto(estado.mes)} ${estado.mes.slice(0, 4)}`;
  elemento('botao-usuario').textContent = nome[0].toUpperCase();
  elemento('botao-usuario').setAttribute('aria-label', `Conta de ${nome}`);

  for (const tela of TELAS) {
    const aberta = tela === estado.tela;
    const link = document.querySelector(`.menu a[href="#${tela}"]`);

    elemento(`tela-${tela}`).hidden = !aberta;
    if (aberta) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}


// --- Tela Início ---

function desenharResumo() {
  const { mes, dados } = estado;
  const entrou = totalDoMes(mes, 'entrada');
  const saiu = totalDoMes(mes, 'gasto');
  const guardado = totalDoMes(mes, 'guardar') - totalDoMes(mes, 'retirar');
  const livre = entrou - saiu - guardado;
  const faltaPagar = somar(dados.contas.filter((conta) => !pagamentoDaConta(conta, mes)));
  const gasto = entrou ? Math.round((saiu / entrou) * 100) : 0;
  const voltaInteira = 2 * Math.PI * 46;

  let detalhe = 'Todas as contas do mês estão pagas.';
  if (!dados.lancamentos.length) detalhe = 'Comece anotando quanto entrou, por exemplo: recebi salário 3200.';
  else if (!dados.contas.length) detalhe = 'Cadastre as contas fixas para saber quanto sobra de verdade.';
  else if (faltaPagar) detalhe = `Falta pagar ${emReais(faltaPagar)} em contas. Depois disso ficam ${emReais(livre - faltaPagar)}.`;

  elemento('titulo-mes').innerHTML = `${nomeDoMes(mes)}<br>de ${mes.slice(0, 4)}`;
  elemento('porcentagem-gasta').textContent = `${gasto}%`;
  elemento('anel-gasto').style.strokeDasharray = `${(porcentagem(saiu, entrou) / 100) * voltaInteira} ${voltaInteira}`;
  elemento('anel-gasto').style.visibility = gasto ? 'visible' : 'hidden';
  elemento('resumo-detalhe').textContent = detalhe;
  elemento('numeros-do-mes').innerHTML = [['Livre no mês', livre], ['Entrou', entrou], ['Saiu', saiu], ['Guardado', guardado]]
    .map(([nome, valor]) => `<div><dt>${nome}</dt><dd class="numero">${numeroGrande(valor)}</dd></div>`)
    .join('');
}

function desenharCategorias() {
  const gastos = lancamentosDoMes(estado.mes, 'gasto');
  const total = somar(gastos);
  const porCategoria = {};

  for (const gasto of gastos) {
    porCategoria[gasto.categoria] = (porCategoria[gasto.categoria] || 0) + gasto.valor;
  }

  const ordenadas = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);

  elemento('lista-categorias').innerHTML = ordenadas
    .slice(0, 7)
    .map(([nome, valor]) => `
      <li>
        <button class="categoria" type="button" data-acao="filtrar-categoria" data-categoria="${limparTexto(nome)}">
          <span>${limparTexto(nome)} <small>${Math.round((valor / total) * 100)}%</small></span>
          <span class="valor">${emReais(valor)}</span>
          <span class="barra"><span style="width: ${porcentagem(valor, ordenadas[0][1])}%"></span></span>
        </button>
      </li>`)
    .join('') || mensagemVazia('Seus gastos aparecem aqui, separados por categoria.');
}

function desenharCalendario() {
  const { mes } = estado;
  const semana = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']; // começa na segunda
  const espacos = (textoParaData(mes).getDay() + 6) % 7;
  const dias = [];

  for (let dia = 1; dia <= diasNoMes(mes); dia++) {
    const data = `${mes}-${doisDigitos(dia)}`;
    const contas = estado.dados.contas.filter((conta) => vencimento(conta, mes) === data);
    const abertas = contas.filter((conta) => !pagamentoDaConta(conta, mes));

    let classe = data === hoje() ? 'calendario__hoje' : '';
    if (abertas.length) classe += data < hoje() ? ' calendario__vencida' : ' calendario__aberta';
    else if (contas.length) classe += ' calendario__paga';

    const nomes = contas.map((conta) => conta.nome).join(', ');
    dias.push(`<li class="${classe}" title="${limparTexto(nomes)}">${dia}</li>`);
  }

  elemento('calendario').innerHTML = [
    ...semana.map((letra) => `<li class="calendario__semana" aria-hidden="true">${letra}</li>`),
    ...Array(espacos).fill('<li aria-hidden="true"></li>'),
    ...dias,
  ].join('');
}

// O cartão verde mostra a conta mais urgente
function desenharProximaConta() {
  const { mes, dados } = estado;
  const proxima = contasPorVencimento().find((conta) => !pagamentoDaConta(conta, mes));

  if (proxima) {
    elemento('cartao-conta').innerHTML = `
      <div>
        <h2>${limparTexto(proxima.nome)}</h2>
        <p>${textoDoVencimento(proxima)}</p>
      </div>
      <div class="cartao__pe">
        <p class="numero">${numeroGrande(proxima.valor)}</p>
        <button class="botao-escuro" type="button" data-acao="pagar-conta" data-id="${limparTexto(proxima.id)}">Pagar</button>
      </div>`;
    return;
  }

  const temContas = dados.contas.length > 0;
  elemento('cartao-conta').innerHTML = `
    <div>
      <h2>${temContas ? 'Contas em dia' : 'Contas fixas'}</h2>
      <p>${temContas ? 'Tudo pago neste mês.' : 'Aluguel, luz, internet: cadastre uma vez e acompanhe todo mês.'}</p>
    </div>
    <div class="cartao__pe">
      <button class="botao-escuro" type="button" data-acao="nova-conta">Nova conta</button>
    </div>`;
}

function desenharCartaoDaReserva() {
  const { custoDeVida, mesesDeProtecao } = estado.dados.ajustes;
  const guardado = totalDaReserva();
  const meta = custoDeVida * mesesDeProtecao;

  elemento('cartao-reserva').innerHTML = `
    <div>
      <h2>Reserva de emergência</h2>
      <p>${meta ? `Meta de ${emReais(meta)}` : '<a href="#reserva" style="color: inherit">Definir a meta</a>'}</p>
    </div>
    <div class="barra"><span style="width: ${porcentagem(guardado, meta)}%"></span></div>
    <div class="cartao__pe">
      <p class="numero">${numeroGrande(guardado)}</p>
      <button type="button" data-acao="novo-lancamento" data-tipo="guardar">Guardar</button>
    </div>`;
}

function desenharUltimos() {
  elemento('lista-ultimos').innerHTML = maisRecentesPrimeiro(lancamentosDoMes(estado.mes))
    .slice(0, 6)
    .map((item) => {
      const data = `${diaDaData(item.data)} ${mesCurto(item.data.slice(0, 7))}`;
      return montarLancamento(item, [item.pagamento, nomeDaPessoa(item.quem), data].join(', '));
    })
    .join('') || mensagemVazia('Nada anotado neste mês ainda.');
}

function desenharCartaoPj() {
  const { faturamento, salarioClt } = estado.dados.ajustes;

  if (!faturamento) {
    elemento('cartao-pj').innerHTML = `
      <div>
        <h2>Virando PJ</h2>
        <p class="suave">Descubra quanto dá para se pagar por mês sem ficar sem férias e 13º.</p>
      </div>
      <div><button type="button" data-acao="ir-para-reserva">Fazer a conta</button></div>`;
    return;
  }

  const salario = Math.round(salarioPossivelComoPj());
  const diferenca = salario - salarioClt;
  const comparacao = `${emReais(Math.abs(diferenca))} ${diferenca < 0 ? 'abaixo' : 'acima'} do CLT de hoje`;

  elemento('cartao-pj').innerHTML = `
    <div>
      <h2>Virando PJ</h2>
      <p class="suave">Salário que cabe, faturando ${emReais(faturamento)}</p>
    </div>
    <div>
      <p class="numero">${numeroGrande(salario)}</p>
      <p>${salarioClt ? comparacao : ''}</p>
    </div>`;
}

function desenharGrafico() {
  const meses = [-5, -4, -3, -2, -1, 0].map((distancia) => {
    const mes = somarMeses(estado.mes, distancia);
    return { mes, entrou: totalDoMes(mes, 'entrada'), saiu: totalDoMes(mes, 'gasto') };
  });

  // O maior valor ocupa a altura toda. O 1 evita divisão por zero.
  const maior = Math.max(1, ...meses.flatMap(({ entrou, saiu }) => [entrou, saiu]));

  elemento('grafico').innerHTML = meses
    .map(({ mes, entrou, saiu }) => `
      <div class="grafico__mes ${mes === estado.mes ? 'grafico__mes--atual' : ''}">
        <div class="grafico__barras" aria-hidden="true">
          <span class="grafico__barra" style="height: ${porcentagem(entrou, maior)}%"></span>
          <span class="grafico__barra grafico__barra--saiu" style="height: ${porcentagem(saiu, maior)}%"></span>
        </div>
        <strong>${mesCurto(mes)}</strong>
        <span title="Entrou">${resumido(entrou)}</span>
        <span class="valor--entrada" title="Saiu">${resumido(saiu)}</span>
      </div>`)
    .join('');

  elemento('comparacao-mes').textContent = compararComMesAnterior(meses[4], meses[5]);
}

function compararComMesAnterior(anterior, atual) {
  if (!anterior.saiu) return '';

  const diferenca = atual.saiu - anterior.saiu;
  const nome = nomeDoMes(anterior.mes);
  const complemento = atual.mes === mesDeHoje() ? ' até agora' : '';

  if (diferenca === 0) return `Gasto igual ao de ${nome}${complemento}.`;
  return `${emReais(Math.abs(diferenca))} a ${diferenca > 0 ? 'mais' : 'menos'} que em ${nome}${complemento}.`;
}


// --- Tela Gastos ---

export function desenharLancamentos() {
  const busca = elemento('filtro-busca').value.trim().toLowerCase();
  const categoria = elemento('filtro-categoria').value;
  const pagamento = elemento('filtro-pagamento').value;
  const quem = Number(elemento('filtro-quem').value);

  const encontrados = maisRecentesPrimeiro(lancamentosDoMes(estado.mes)).filter((item) =>
    (!busca || item.nome.toLowerCase().includes(busca)) &&
    (!categoria || item.categoria === categoria) &&
    (!pagamento || item.pagamento === pagamento) &&
    (!quem || item.quem === quem));

  // Junta os lançamentos do mesmo dia embaixo de um título só
  const dias = [...new Set(encontrados.map((item) => item.data))];

  elemento('lista-lancamentos').innerHTML = dias
    .map((data) => {
      const linhas = encontrados
        .filter((item) => item.data === data)
        .map((item) => montarLancamento(item, [nomeDaOrigem(item), item.pagamento, nomeDaPessoa(item.quem)].join(', ')))
        .join('');
      return `
        <h3 class="dia"><time datetime="${data}">${dataPorExtenso(data)}</time></h3>
        <ul>${linhas}</ul>`;
    })
    .join('') || '<p class="suave">Nada encontrado neste mês.</p>';

  const gastos = encontrados.filter((item) => item.tipo === 'gasto');
  elemento('total-filtrado').textContent = `Gastos: ${emReais(somar(gastos))}`;
}


// --- Tela Contas ---

function desenharContas() {
  const contas = contasPorVencimento();
  const total = somar(contas);
  const pago = somar(contas.filter((conta) => pagamentoDaConta(conta, estado.mes)));

  elemento('contas-resumo').textContent = `${emReais(pago)} pagos de ${emReais(total)}`;
  elemento('contas-progresso').style.width = `${porcentagem(pago, total)}%`;

  elemento('lista-contas').innerHTML = contas
    .map((conta) => {
      const pagamento = pagamentoDaConta(conta, estado.mes);
      const situacao = pagamento ? `Paga dia ${diaDaData(pagamento.data)}` : textoDoVencimento(conta);
      const classe = !pagamento && estaVencida(conta) ? 'alerta' : '';
      const id = limparTexto(conta.id);
      const nome = limparTexto(conta.nome);

      return `
        <li class="conta">
          <button class="conta__marcador" type="button" data-acao="pagar-conta" data-id="${id}"
            aria-pressed="${Boolean(pagamento)}" aria-label="${nome} paga">${pagamento ? '✓' : ''}</button>
          <button class="conta__editar" type="button" data-acao="editar-conta" data-id="${id}">
            ${nome}
            <small class="${classe}">${situacao}</small>
          </button>
          <span class="valor">${emReais(conta.valor)}</span>
        </li>`;
    })
    .join('') || '<li class="suave" style="margin-top: 14px">Cadastre aluguel, luz, internet e o que mais vence todo mês.</li>';
}


// --- Tela Reserva ---

export function desenharReserva() {
  const { custoDeVida, mesesDeProtecao, faturamento, imposto, custosFixos, salarioClt } = estado.dados.ajustes;
  const guardado = totalDaReserva();
  const meta = custoDeVida * mesesDeProtecao;

  let textoDaMeta = 'Preencha a sua meta para acompanhar.';
  if (meta && guardado >= meta) textoDaMeta = `Meta de ${emReais(meta)} alcançada.`;
  else if (meta) textoDaMeta = `Meta de ${emReais(meta)}. Faltam ${emReais(meta - guardado)}.`;

  const mesesCobertos = custoDeVida ? (guardado / custoDeVida).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '';

  elemento('reserva-valor').innerHTML = numeroGrande(guardado);
  elemento('reserva-progresso').style.width = `${porcentagem(guardado, meta)}%`;
  elemento('reserva-meta').textContent = textoDaMeta;
  elemento('reserva-cobertura').textContent = custoDeVida ? `Hoje cobre ${mesesCobertos} meses da casa.` : '';

  elemento('lista-reserva').innerHTML = maisRecentesPrimeiro(
    estado.dados.lancamentos.filter(({ tipo }) => tipo === 'guardar' || tipo === 'retirar'))
    .slice(0, 12)
    .map((item) => montarLancamento(item, [
      item.tipo === 'guardar' ? 'Guardado' : 'Retirado',
      item.data.split('-').reverse().join('/'),
      nomeDaPessoa(item.quem),
    ].join(', ')))
    .join('') || mensagemVazia('Guarde o primeiro valor para começar.');

  // A conta do PJ
  const valorDoImposto = faturamento * (imposto / 100);
  const salario = faturamento ? salarioPossivelComoPj() : 0;
  const diferenca = salario - salarioClt;

  elemento('calculo-pj').innerHTML = [
    ['Imposto por mês faturado', valorDoImposto],
    ['Sobra no mês, depois dos custos', faturamento - valorDoImposto - custosFixos],
    [diferenca < 0 ? 'Abaixo do CLT de hoje' : 'Acima do CLT de hoje', Math.abs(diferenca)],
    ['Salário que cabe', salario],
  ]
    .map(([nome, valor]) => `<div><dt>${nome}</dt><dd class="valor">${emReais(Math.round(valor))}</dd></div>`)
    .join('');
}


export function desenharTudo() {
  desenharTopo();
  desenharResumo();
  desenharCategorias();
  desenharCalendario();
  desenharProximaConta();
  desenharCartaoDaReserva();
  desenharUltimos();
  desenharCartaoPj();
  desenharGrafico();
  desenharLancamentos();
  desenharContas();
  desenharReserva();
}
