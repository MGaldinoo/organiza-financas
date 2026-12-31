// Desenho das telas. Aqui nada é gravado: só se lê os dados e se monta o HTML.

import {
  CATEGORIAS, CATEGORIAS_DE_ENTRADA, dataPorExtenso, diaDaData, diasNoMes, doisDigitos, elemento,
  emReais, hoje, ICONES, limparTexto, mesCurto, mesDeHoje, montarOpcoes, nomeDoMes, numeroGrande,
  resumido, somar, somarMeses, TELAS, textoParaData,
} from './apoio.js';
import { ehParcelada, temPrazo, mesDaParcela, parcelaDoMes, situacaoDaCompra, valorDaParcela } from './parcelas.js';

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
const diaEMes = (data) => `${diaDaData(data)} ${mesCurto(data.slice(0, 7))}`;

const maisRecentesPrimeiro = (itens) => [...itens].reverse().sort((a, b) => b.data.localeCompare(a.data));

// As contas fixas valem em todos os meses. As compras, só enquanto houver parcela.
// Nas compras, "numero" diz qual parcela é e o valor é o daquela parcela.
export const contasDoMes = (mes) => estado.dados.contas
  .map((conta) => {
    if (!temPrazo(conta)) return conta;
    const numero = parcelaDoMes(conta, mes);
    return { ...conta, numero, valor: valorDaParcela(conta, numero) };
  })
  .filter((conta) => conta.numero !== 0)
  .sort((a, b) => a.dia - b.dia);

// Parcela paga antes do cadastro não tem lançamento, por isso vem sem data
export function pagamentoDaConta(conta, mes) {
  const pagamentos = estado.dados.lancamentos.filter((item) => item.contaId === conta.id);
  if (!conta.numero) return pagamentos.find((item) => item.data.startsWith(mes));
  if (!ehParcelada(conta)) return pagamentos[0];
  if (conta.numero <= conta.jaPagas) return { data: '' };
  return pagamentos.find((item) => item.parcela === conta.numero);
}

const situacao = (compra) => situacaoDaCompra(compra, estado.dados.lancamentos);

// Conta que vence dia 31 cai no último dia dos meses mais curtos
export const vencimento = (conta, mes) => `${mes}-${doisDigitos(Math.min(conta.dia, diasNoMes(mes)))}`;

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

// A contagem regressiva: 10 de 10, 9 de 10, 8 de 10...
const contagem = (faltam, parcelas) => `${faltam === 1 ? 'Falta' : 'Faltam'} ${faltam} de ${parcelas}`;

// Um risquinho por parcela, nas cores da legenda: branco paga, verde falta, rosa vencida
function montarRisquinhos(compra, abertas) {
  if (compra.parcelas > 60) {
    const pagas = compra.parcelas - abertas.length;
    return `<div class="barra barra--longa"><span style="width: ${porcentagem(pagas, compra.parcelas)}%"></span></div>`;
  }

  const riscos = Array.from({ length: compra.parcelas }, (_, posicao) => {
    const numero = posicao + 1;
    if (!abertas.includes(numero)) return '<span></span>';
    const vencida = vencimento(compra, mesDaParcela(compra, numero)) < hoje();
    return `<span class="${vencida ? 'risquinhos__vencida' : 'risquinhos__aberta'}"></span>`;
  });
  return `<div class="risquinhos" aria-hidden="true">${riscos.join('')}</div>`;
}

const LAPIS = 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3';
const LIXEIRA = 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5';

const montarFerramenta = (acao, id, rotulo, desenho) => `
  <button class="ferramenta" type="button" data-acao="${acao}" data-id="${id}" aria-label="${rotulo}" title="${rotulo}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${desenho}"/></svg>
  </button>`;

// Editar e excluir, sempre à vista
const montarFerramentas = (id, nome) => `
  <span class="ferramentas">
    ${montarFerramenta('editar-conta', id, `Editar ${nome}`, LAPIS)}
    ${montarFerramenta('apagar-conta', id, `Excluir ${nome}`, LIXEIRA)}
  </span>`;

const primeiroNome = (nome) => {
  const primeiro = nome.trim().split(/\s+/)[0];
  return primeiro[0].toUpperCase() + primeiro.slice(1);
};

function montarCompra(compra) {
  const { abertas, faltam, proxima, valorQueFalta } = situacao(compra);
  const id = limparTexto(compra.id);
  const ultimoMes = mesDaParcela(compra, compra.parcelas);
  const vence = faltam ? vencimento(compra, mesDaParcela(compra, proxima)) : '';
  const atrasadas = abertas.filter((numero) => vencimento(compra, mesDaParcela(compra, numero)) < hoje()).length;

  let detalhe = `${compra.parcelas}x de ${emReais(compra.valor)} todo dia ${compra.dia}`;
  if (atrasadas === 1) detalhe = `${proxima}ª parcela venceu em ${diaEMes(vence)}`;
  else if (atrasadas) detalhe = `${atrasadas} parcelas atrasadas`;

  const adiantando = vence.slice(0, 7) > mesDeHoje();
  const rodape = faltam ? `
      <div class="compra__pe">
        <p>${emReais(valorQueFalta)} <small>até ${mesCurto(ultimoMes)} de ${ultimoMes.slice(0, 4)}</small></p>
        <button class="${adiantando ? '' : 'botao-verde'}" type="button" data-acao="pagar-parcela" data-id="${id}">
          ${adiantando ? 'Adiantar' : 'Pagar'} ${proxima}ª
        </button>
      </div>` : '';

  return `
    <li class="compra ${faltam ? '' : 'compra--quitada'}">
      <button class="compra__nome" type="button" data-acao="editar-conta" data-id="${id}">
        ${limparTexto(compra.nome)}
        <small class="${atrasadas ? 'alerta' : ''}">${detalhe}</small>
      </button>
      <strong class="selo ${atrasadas ? 'selo--alerta' : ''}">${faltam ? contagem(faltam, compra.parcelas) : '✓ Quitada'}</strong>
      ${montarRisquinhos(compra, abertas)}${rodape}
      ${montarFerramentas(id, limparTexto(compra.nome))}
    </li>`;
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
  const { nome, par } = estado.dados.usuario;
  elemento('botao-usuario').textContent = nome[0].toUpperCase();

  // Quem vê os lançamentos precisa estar sempre claro
  elemento('rodape-privacidade').textContent = par
    ? `Conta de casal com ${primeiroNome(par)}: o que um lança, o outro vê. Mais ninguém.`
    : 'Organiza Finanças. Seus lançamentos são só seus: ninguém mais consegue ver.';
  elemento('usuario-par').textContent = par ? `Conta de casal com ${primeiroNome(par)}` : '';
  elemento('mes-atual').textContent = `${mesCurto(estado.mes)} ${estado.mes.slice(0, 4)}`;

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
  const contas = contasDoMes(mes);
  const entrou = totalDoMes(mes, 'entrada');
  const saiu = totalDoMes(mes, 'gasto');
  const guardado = totalDoMes(mes, 'guardar') - totalDoMes(mes, 'retirar');
  const livre = entrou - saiu - guardado;
  const faltaPagar = somar(contas.filter((conta) => !pagamentoDaConta(conta, mes)));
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
  elemento('numeros-do-mes').innerHTML = [[`Livre em ${nomeDoMes(mes)}`, livre], ['Entrou', entrou], ['Saiu', saiu], ['Guardado', guardado]]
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
  const doMes = contasDoMes(mes);
  const espacos = (textoParaData(mes).getDay() + 6) % 7;
  const dias = [];

  for (let dia = 1; dia <= diasNoMes(mes); dia++) {
    const data = `${mes}-${doisDigitos(dia)}`;
    const contas = doMes.filter((conta) => vencimento(conta, mes) === data);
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
  const proxima = contasDoMes(mes).find((conta) => !pagamentoDaConta(conta, mes));

  if (proxima) {
    elemento('cartao-conta').innerHTML = `
      <div>
        <h2>${limparTexto(proxima.nome)}</h2>
        <p>${textoDoVencimento(proxima)}</p>
        ${ehParcelada(proxima) ? `<p><strong>${contagem(situacao(proxima).faltam, proxima.parcelas)} parcelas</strong></p>` : ''}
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
      <p>${temContas ? 'Tudo pago neste mês.' : 'Cadastre aluguel, luz e internet.'}</p>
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

// Só aparece quando há compra com parcela em aberto. As que terminam antes vêm primeiro.
function desenharParcelasDoInicio() {
  const compras = comprasPorTermino().filter((compra) => situacao(compra).faltam);
  elemento('bloco-parcelas').hidden = !compras.length;
  elemento('parcelas-total').textContent = textoDoTotal(compras);
  elemento('lista-parcelas').innerHTML = compras.map(montarCompra).join('');
}

const comprasPorTermino = () => estado.dados.contas
  .filter(ehParcelada)
  .sort((a, b) => mesDaParcela(a, a.parcelas).localeCompare(mesDaParcela(b, b.parcelas)));

const textoDoTotal = (compras) =>
  `Falta pagar ${emReais(compras.reduce((total, compra) => total + situacao(compra).valorQueFalta, 0))}`;

function desenharUltimos() {
  elemento('lista-ultimos').innerHTML = maisRecentesPrimeiro(lancamentosDoMes(estado.mes))
    .slice(0, 6)
    .map((item) => montarLancamento(item, `${item.pagamento}, ${diaEMes(item.data)}`))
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

// As que vêm prontas e as que a pessoa criou. "Outros" fecha a lista.
export function categoriasDe(tipo) {
  const prontas = tipo === 'entrada' ? CATEGORIAS_DE_ENTRADA : CATEGORIAS;
  const usadas = estado.dados.lancamentos.filter((item) => item.tipo === tipo).map((item) => item.categoria);
  if (tipo === 'gasto') usadas.push(...estado.dados.contas.map((conta) => conta.categoria));

  const criadas = [...new Set(usadas)].filter((categoria) => !prontas.includes(categoria)).sort();
  return [...prontas.slice(0, -1), ...criadas, prontas[prontas.length - 1]];
}

function atualizarFiltro() {
  const filtro = elemento('filtro-categoria');
  const escolhida = filtro.value;
  filtro.innerHTML = montarOpcoes([...categoriasDe('gasto'), ...categoriasDe('entrada'), 'Reserva'], 'Todas');
  filtro.value = escolhida;
  if (filtro.selectedIndex < 0) filtro.value = '';
}

export function desenharLancamentos() {
  const busca = elemento('filtro-busca').value.trim().toLowerCase();
  const categoria = elemento('filtro-categoria').value;
  const pagamento = elemento('filtro-pagamento').value;

  const encontrados = maisRecentesPrimeiro(lancamentosDoMes(estado.mes)).filter((item) =>
    (!busca || item.nome.toLowerCase().includes(busca)) &&
    (!categoria || item.categoria === categoria) &&
    (!pagamento || item.pagamento === pagamento));

  // Junta os lançamentos do mesmo dia embaixo de um título só
  const dias = [...new Set(encontrados.map((item) => item.data))];

  elemento('lista-lancamentos').innerHTML = dias
    .map((data) => {
      const linhas = encontrados
        .filter((item) => item.data === data)
        .map((item) => montarLancamento(item, `${nomeDaOrigem(item)}, ${item.pagamento}`))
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

const GRUPOS_DE_CONTAS = [
  ['Todo mês', (conta) => !temPrazo(conta)],
  ['Parceladas', ehParcelada],
  ['Só uma vez', (conta) => conta.parcelas === 1],
];

// Conta já paga vale o que foi pago de verdade, mesmo que a conta mude depois
const valorNoMes = (conta) => pagamentoDaConta(conta, estado.mes)?.valor || conta.valor;
const somarNoMes = (contas) => contas.reduce((total, conta) => total + valorNoMes(conta), 0);

function montarConta(conta) {
  const pagamento = pagamentoDaConta(conta, estado.mes);
  const quando = pagamento ? textoDoPagamento(pagamento) : textoDoVencimento(conta);
  const parcela = ehParcelada(conta) ? `Parcela ${conta.numero} de ${conta.parcelas}. ` : '';
  const classe = !pagamento && estaVencida(conta) ? 'alerta' : '';
  const id = limparTexto(conta.id);
  const nome = limparTexto(conta.nome);

  // As parceladas se editam e se excluem no quadro delas, que mostra a compra inteira
  return `
    <li class="conta">
      <button class="conta__marcador" type="button" data-acao="pagar-conta" data-id="${id}"
        aria-pressed="${Boolean(pagamento)}" aria-label="${nome} paga">${pagamento ? '✓' : ''}</button>
      <button class="conta__editar" type="button" data-acao="editar-conta" data-id="${id}">
        ${nome}
        <small class="${classe}">${parcela}${quando}</small>
      </button>
      <span class="valor">${emReais(valorNoMes(conta))}</span>
      ${ehParcelada(conta) ? '' : montarFerramentas(id, nome)}
    </li>`;
}

function desenharContas() {
  const contas = contasDoMes(estado.mes);
  const total = somarNoMes(contas);
  const pago = somarNoMes(contas.filter((conta) => pagamentoDaConta(conta, estado.mes)));

  elemento('contas-resumo').textContent = `${emReais(pago)} pagos de ${emReais(total)}`;
  elemento('contas-progresso').style.width = `${porcentagem(pago, total)}%`;

  elemento('lista-contas').innerHTML = GRUPOS_DE_CONTAS.map(([titulo, pertence]) => {
    const doGrupo = contas.filter(pertence);
    if (!doGrupo.length) return '';
    return `
      <li class="conta-grupo"><h3>${titulo}</h3><span class="valor">${emReais(somarNoMes(doGrupo))}</span></li>
      ${doGrupo.map(montarConta).join('')}`;
  }).join('') || '<li class="suave" style="margin-top: 14px">Cadastre aluguel, luz, internet e o que mais vence todo mês.</li>';

  desenharCompras();
}

function textoDoPagamento({ data }) {
  if (!data) return 'Já estava paga';
  return data.startsWith(estado.mes) ? `Paga dia ${diaDaData(data)}` : `Paga em ${diaEMes(data)}`;
}

// As quitadas vão para o fim da lista
function desenharCompras() {
  const compras = comprasPorTermino();
  const abertas = compras.filter((compra) => situacao(compra).faltam);
  const quitadas = compras.filter((compra) => !situacao(compra).faltam);

  elemento('compras-total').textContent = abertas.length ? textoDoTotal(abertas) : '';
  elemento('compras-legenda').hidden = !abertas.length;
  elemento('lista-compras').innerHTML = [...abertas, ...quitadas].map(montarCompra).join('')
    || '<li class="suave">Comprou algo em várias vezes? Cadastre aqui e veja quantas parcelas faltam.</li>';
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
  desenharParcelasDoInicio();
  desenharUltimos();
  desenharCartaoPj();
  desenharGrafico();
  atualizarFiltro();
  desenharLancamentos();
  desenharContas();
  desenharReserva();
}
