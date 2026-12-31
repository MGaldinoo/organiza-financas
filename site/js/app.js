// ============================================================
// ORGANIZA FINANÇAS
//
// 1. Conversa com o servidor     4. Janelas de cadastro
// 2. Entrar e sair               5. Cliques e formulários
// 3. Mudanças e desfazer         6. Início de tudo
// ============================================================

import {
  criarId, diaDaData, elemento, emReais, hoje, lerDinheiro,
  mesDeHoje, montarOpcoes, nomeDoMes, PAGAMENTOS, semCifrao, somarMeses, TELAS,
} from './apoio.js';
import { descobrirCategoria, lerCompraParcelada, lerFrase } from './frase.js';
import { dividir, ehParcelada, mesDaParcela, situacaoDaCompra, temPrazo, valorDaParcela } from './parcelas.js';
import {
  categoriasDe, contasDoMes, desenharLancamentos, desenharReserva, desenharTudo, estado, pagamentoDaConta, vencimento,
} from './telas.js';


/* 1. CONVERSA COM O SERVIDOR */

class ErroDoServidor extends Error {
  constructor(mensagem, codigo) {
    super(mensagem);
    this.codigo = codigo;
  }
}

async function pedir(caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(`/api/${caminho}`, corpo && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new ErroDoServidor('Sem internet. Confira a conexão e tente de novo.', 0);
  }

  const conteudo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new ErroDoServidor(conteudo.erro || 'O servidor não respondeu. Tente de novo.', resposta.status);
  return conteudo;
}

const AJUSTES_EM_BRANCO = {
  custoDeVida: 0, mesesDeProtecao: 6, faturamento: 0, imposto: 0, custosFixos: 0, salarioClt: 0,
};

let ultimaBusca = 0;

function receberDados(dados) {
  dados.ajustes = { ...AJUSTES_EM_BRANCO, ...dados.ajustes };
  estado.dados = dados;
  ultimaBusca = Date.now();
}

async function buscarDados() {
  receberDados(await pedir('dados'));
}


/* 2. ENTRAR E SAIR */

let modoDeAcesso = 'entrar';

function mostrarSomente(id) {
  for (const parte of ['carregando', 'sem-rede', 'porta', 'painel']) elemento(parte).hidden = parte !== id;
}

function escolherModo(modo) {
  const cadastrando = modo === 'cadastrar';
  modoDeAcesso = modo;
  elemento('form-acesso').dataset.modo = modo; // o CSS anima a troca a partir daqui
  elemento('modo-entrar').setAttribute('aria-pressed', String(!cadastrando));
  elemento('modo-cadastrar').setAttribute('aria-pressed', String(cadastrando));
  elemento('acesso-nome').disabled = !cadastrando;
  elemento('acesso-senha').autocomplete = cadastrando ? 'new-password' : 'current-password';
  elemento('acesso-senha').placeholder = cadastrando ? 'Pelo menos 8 caracteres' : '';
  elemento('acesso-enviar').textContent = cadastrando ? 'Criar minha conta' : 'Entrar';
  elemento('acesso-erro').textContent = '';
  elemento('acesso-recado').textContent = '';
}

function alternarSenha() {
  mostrarSenha(elemento('acesso-senha').type === 'password');
}

function mostrarSenha(mostrar) {
  elemento('acesso-senha').type = mostrar ? 'text' : 'password';
  elemento('ver-senha').textContent = mostrar ? 'Ocultar' : 'Mostrar';
  elemento('ver-senha').setAttribute('aria-pressed', String(mostrar));
}

// Conta criada: volta para Entrar com o e-mail pronto, faltando só a senha
function pedirEntrada() {
  escolherModo('entrar');
  mostrarSenha(false);
  elemento('acesso-nome').value = '';
  elemento('acesso-senha').value = '';
  elemento('acesso-recado').textContent = 'Conta criada! Agora entre com a sua senha.';
  elemento('acesso-senha').focus();
}

async function enviarAcesso(evento) {
  evento.preventDefault();
  const botao = elemento('acesso-enviar');
  if (botao.disabled) return;
  botao.disabled = true;
  elemento('acesso-erro').textContent = '';

  try {
    await pedir(modoDeAcesso, {
      nome: elemento('acesso-nome').value,
      email: elemento('acesso-email').value,
      senha: elemento('acesso-senha').value,
    });
    if (modoDeAcesso === 'cadastrar') {
      pedirEntrada();
      return;
    }
    await abrirPainel();
    elemento('form-acesso').reset();
    mostrarSenha(false);
  } catch (erro) {
    elemento('acesso-erro').textContent = erro.message;
  } finally {
    botao.disabled = false;
  }
}

async function sair() {
  try {
    await pedir('sair', {});
  } catch (erro) {
    mostrarAviso(erro.message);
    return;
  }
  elemento('janela-usuario').close();
  elemento('aviso').hidden = true;
  desfazerUltima = null;
  estado.dados = null;
  mostrarPorta();
}

function mostrarPorta() {
  escolherModo('entrar');
  mostrarSomente('porta');
}

// Recarregar traz os dados novos e também a versão nova do site.
// Antes confere a conexão, para não trocar o painel por uma tela de erro.
async function atualizar(botao) {
  botao.disabled = true;
  try {
    await pedir('dados');
    location.reload();
  } catch (erro) {
    botao.disabled = false;
    if (erro.codigo === 401) mostrarPorta();
    else mostrarAviso(erro.message);
  }
}

// Sem conta aberta, mostra a porta. Qualquer outro problema é de conexão.
function tratarAbertura(erro) {
  if (erro.codigo === 401) {
    mostrarPorta();
    return;
  }
  elemento('sem-rede-texto').textContent = erro.message;
  mostrarSomente('sem-rede');
}


/* 3. MUDANÇAS E DESFAZER
   A tela muda na hora e o servidor é avisado em seguida.
   Se ele recusar, tudo volta a ser como estava. */

let desfazerUltima = null;
let relogioDoAviso;

// Uma mudança por vez, na ordem dos toques, mesmo com a internet lenta
let fila = Promise.resolve();
let naFila = 0;

function enviar(operacao) {
  naFila++;
  const envio = fila.then(() => pedir('operacao', operacao)).finally(() => { naFila--; });
  fila = envio.catch(() => {});
  return envio;
}

const LISTA_DA_OPERACAO = { lancamento: 'lancamentos', conta: 'contas' };

function aplicarNaTela({ acao, item, id }) {
  const [verbo, assunto] = acao.split('-');
  if (assunto === 'ajustes') {
    estado.dados.ajustes = item;
    return;
  }

  const lista = estado.dados[LISTA_DA_OPERACAO[assunto]];
  const posicao = lista.findIndex((existente) => existente.id === (id || item.id));
  if (verbo === 'excluir') lista.splice(posicao, 1);
  else if (posicao >= 0) lista[posicao] = item;
  else lista.push(item);
}

// A operação que desfaz a outra
function inverter({ acao, item, id }) {
  const assunto = acao.split('-')[1];
  const anterior = estado.dados[LISTA_DA_OPERACAO[assunto]].find((existente) => existente.id === (id || item.id));
  return anterior ? { acao: `salvar-${assunto}`, item: { ...anterior } } : { acao: `excluir-${assunto}`, id: item.id };
}

// Aceita uma mudança ou várias que andam juntas, como cadastrar a conta já paga
async function alterar(mensagem, mudancas, { podeDesfazer = true } = {}) {
  const contrarias = [];
  for (const operacao of [mudancas].flat()) {
    contrarias.unshift(inverter(operacao));
    aplicarNaTela(operacao);
  }
  desenharTudo();
  mostrarAviso(mensagem);

  let enviadas = 0;
  try {
    for (const operacao of [mudancas].flat()) {
      await enviar(operacao);
      enviadas++;
    }
    if (!podeDesfazer) return;
    desfazerUltima = contrarias;
    mostrarAviso(mensagem, true);
  } catch (erro) {
    contrarias.forEach(aplicarNaTela);
    desenharTudo();
    // O que já tinha chegado ao banco também volta atrás
    if (enviadas) contrarias.slice(-enviadas).forEach((operacao) => enviar(operacao).catch(() => {}));
    avisarErro(erro);
  }
}

function avisarErro(erro) {
  if (erro.codigo === 401) mostrarPorta();
  mostrarAviso(`Não foi salvo. ${erro.message}`);
}

function desfazer() {
  if (!desfazerUltima) return;
  const operacao = desfazerUltima;
  desfazerUltima = null;
  alterar('Desfeito', operacao, { podeDesfazer: false });
}

function mostrarAviso(mensagem, comDesfazer = false) {
  elemento('aviso-texto').textContent = mensagem;
  elemento('aviso-desfazer').hidden = !comDesfazer;
  elemento('aviso').hidden = false;

  clearTimeout(relogioDoAviso);
  relogioDoAviso = setTimeout(() => { elemento('aviso').hidden = true; }, 7000);
}


/* 4. JANELAS DE CADASTRO */

let idEmEdicao = null; // vazio quando é um cadastro novo

const tipoEscolhido = () => document.querySelector('input[name="tipo"]:checked').value;
const mexeNaReserva = (tipo) => tipo === 'guardar' || tipo === 'retirar';

const acharLancamento = (id) => estado.dados.lancamentos.find((item) => item.id === id);
const acharConta = (id) => estado.dados.contas.find((conta) => conta.id === id);

// --- Categorias: as prontas, as que a pessoa já criou e a opção de criar outra ---

const CRIAR_CATEGORIA = '+ Criar categoria';

function preencherCategorias(id, tipo, escolhida) {
  const lista = categoriasDe(tipo);
  if (escolhida && !lista.includes(escolhida)) lista.push(escolhida);
  elemento(id).innerHTML = montarOpcoes([...lista, CRIAR_CATEGORIA]);
  if (escolhida) elemento(id).value = escolhida;
  elemento(`${id}-nova`).value = '';
  elemento(`${id}-nova`).hidden = true;
}

function lerCategoria(id) {
  const escolhida = elemento(id).value;
  if (escolhida !== CRIAR_CATEGORIA) return escolhida;

  const nova = elemento(`${id}-nova`).value.trim();
  if (!nova) return 'Outros';
  const igual = [...elemento(id).options].find((opcao) => opcao.value.toLowerCase() === nova.toLowerCase());
  return igual ? igual.value : nova[0].toUpperCase() + nova.slice(1);
}

// Enquanto a pessoa não escolhe, o nome digitado sugere: "conta de luz" vira Energia
function sugerirCategoria(janela) {
  const campo = elemento(`${janela}-categoria`);
  if (idEmEdicao || campo.dataset.escolhida) return;
  campo.value = descobrirCategoria(elemento(`${janela}-nome`).value.toLowerCase(), 'gasto');
}

// Cada tipo tem suas categorias. A reserva não precisa de nenhuma.
function ajustarCategorias(categoria) {
  const tipo = tipoEscolhido();

  elemento('grupo-categoria').hidden = mexeNaReserva(tipo);
  if (!mexeNaReserva(tipo)) preencherCategorias('lancamento-categoria', tipo, categoria);
}

// Só um gasto novo pode virar compra parcelada
function mostrarParcelar() {
  elemento('lancamento-parcelar').hidden = Boolean(idEmEdicao) || tipoEscolhido() !== 'gasto';
}

// Serve para criar, para editar e para conferir um comprovante compartilhado
function abrirLancamento(item = {}) {
  const editando = Boolean(acharLancamento(item.id));
  idEmEdicao = editando ? item.id : null;

  elemento('lancamento-titulo').textContent = editando ? 'Editar lançamento' : 'Novo lançamento';
  elemento(`tipo-${item.tipo || 'gasto'}`).checked = true;
  ajustarCategorias(item.categoria);
  elemento('lancamento-valor').value = item.valor ? semCifrao(item.valor) : '';
  elemento('lancamento-nome').value = item.nome || '';
  elemento('lancamento-pagamento').value = item.pagamento || PAGAMENTOS[0];
  elemento('lancamento-data').value = item.data || hoje();
  elemento('lancamento-excluir').hidden = !editando;
  mostrarParcelar();
  elemento('lancamento-erro').textContent = '';

  elemento('janela-lancamento').showModal();
  if (!item.valor) elemento('lancamento-valor').focus();
}

// --- Conta: de todo mês ou de uma vez só ---

const vezEscolhida = () => document.querySelector('input[name="vez"]:checked').value;

// A de todo mês pede o dia do vencimento. A de uma vez pede a data, no calendário.
function ajustarConta() {
  const avulsa = vezEscolhida() === 'avulsa';
  elemento('grupo-dia').hidden = avulsa;
  elemento('grupo-data').hidden = !avulsa;
  elemento('grupo-paga').hidden = !avulsa || Boolean(idEmEdicao);
}

// Feira de hoje, em geral, já foi paga. Boleto da semana que vem, não.
function sugerirPaga() {
  elemento('conta-paga').checked = elemento('conta-data').value <= hoje();
}

function abrirConta(conta) {
  idEmEdicao = conta ? conta.id : null;

  elemento('conta-titulo').textContent = conta ? 'Editar conta' : 'Nova conta';
  elemento(conta && temPrazo(conta) ? 'vez-avulsa' : 'vez-mensal').checked = true;
  elemento('vez-opcao-parcelada').hidden = Boolean(conta);
  elemento('conta-nome').value = conta ? conta.nome : '';
  elemento('conta-valor').value = conta ? semCifrao(valorParaEditar(conta)) : '';
  elemento('conta-dia').value = conta ? conta.dia : '';
  elemento('conta-data').value = conta ? vencimento(conta, conta.inicio || estado.mes) : hoje();
  elemento('conta-pagamento').value = conta?.pagamento || PAGAMENTOS[0];
  preencherCategorias('conta-categoria', 'gasto', conta ? conta.categoria : 'Outros');
  elemento('conta-categoria').dataset.escolhida = '';
  elemento('conta-excluir').hidden = !conta;
  elemento('conta-erro').textContent = '';
  sugerirPaga();
  ajustarConta();

  elemento('janela-conta').showModal();
  if (!conta) elemento('conta-nome').focus();
}

// Se a conta já foi paga neste mês, o valor que aparece na lista é o do pagamento
const pagamentoDoMes = (conta) => {
  const doMes = contasDoMes(estado.mes).find((existente) => existente.id === conta.id);
  return doMes && pagamentoDaConta(doMes, estado.mes);
};
const valorParaEditar = (conta) => pagamentoDoMes(conta)?.valor || conta.valor;

// Escolheu Parcelada: segue para a janela de compra com o que já foi digitado
function trocarParaCompra() {
  elemento('janela-conta').close();
  abrirCompra({
    nome: elemento('conta-nome').value.trim(),
    total: lerDinheiro(elemento('conta-valor').value),
    categoria: lerCategoria('conta-categoria'),
  });
}

function salvarLancamento(evento) {
  evento.preventDefault();
  if (!elemento('janela-lancamento').open) return; // toque repetido

  const tipo = tipoEscolhido();
  const valor = lerDinheiro(elemento('lancamento-valor').value);
  const data = elemento('lancamento-data').value;

  if (!valor || !data) {
    elemento('lancamento-erro').textContent = valor ? 'Escolha a data.' : 'Digite um valor maior que zero.';
    return;
  }

  const categoria = mexeNaReserva(tipo) ? 'Reserva' : lerCategoria('lancamento-categoria');
  const nomePadrao = { guardar: 'Guardado', retirar: 'Retirada' }[tipo] || categoria;
  const nome = elemento('lancamento-nome').value.trim() || nomePadrao;
  const item = {
    ...(acharLancamento(idEmEdicao) || { id: criarId() }),
    tipo,
    valor,
    data,
    categoria,
    nome,
    pagamento: elemento('lancamento-pagamento').value,
  };

  elemento('janela-lancamento').close();
  estado.mes = data.slice(0, 7); // mostra o mês em que o lançamento caiu
  alterar(idEmEdicao ? 'Lançamento atualizado' : `${nome}, ${emReais(valor)}`, { acao: 'salvar-lancamento', item });
}

function salvarConta(evento) {
  evento.preventDefault();
  if (!elemento('janela-conta').open) return; // toque repetido

  const nome = elemento('conta-nome').value.trim();
  const valor = lerDinheiro(elemento('conta-valor').value);
  const avulsa = vezEscolhida() === 'avulsa';
  const data = elemento('conta-data').value;
  const dia = avulsa ? diaDaData(data) : Number(elemento('conta-dia').value);

  let erro = '';
  if (!nome) erro = 'Diga o nome da conta.';
  else if (!valor) erro = 'Digite um valor maior que zero.';
  else if (avulsa && !data) erro = 'Escolha a data.';
  else if (!Number.isInteger(dia) || dia < 1 || dia > 31) erro = 'O dia do vencimento vai de 1 a 31.';
  if (erro) {
    elemento('conta-erro').textContent = erro;
    return;
  }

  const anterior = acharConta(idEmEdicao);
  const pagamento = anterior && pagamentoDoMes(anterior);
  const item = {
    id: idEmEdicao || criarId(),
    nome,
    valor,
    dia,
    categoria: lerCategoria('conta-categoria'),
    pagamento: elemento('conta-pagamento').value,
    ...(avulsa && { total: valor, parcelas: 1, inicio: data.slice(0, 7), jaPagas: 0 }),
  };

  const mudancas = [{ acao: 'salvar-conta', item }];
  if (pagamento) {
    // O gasto que esta conta gerou no mês acompanha a correção
    const { categoria, pagamento: forma } = item;
    mudancas.push({ acao: 'salvar-lancamento', item: { ...pagamento, nome, valor, categoria, pagamento: forma } });
  } else if (avulsa && !anterior && elemento('conta-paga').checked) {
    mudancas.push(montarPagamento(item, item.inicio, { data, parcela: 1 }));
  }

  elemento('janela-conta').close();
  if (avulsa) estado.mes = item.inicio; // mostra o mês em que a conta caiu
  alterar(idEmEdicao ? 'Conta atualizada' : `${nome} cadastrada`, mudancas);
}

// --- Compra parcelada ---

// Quem manda na conta: o último dos dois campos em que a pessoa mexeu
let valorDigitado = 'total';
let dataOriginal = '';

const lerInteiro = (id) => Number(elemento(id).value.trim() || NaN);

// O próximo dia 5, por exemplo. Sem dia, vale o mesmo dia de hoje no mês que vem.
function proximoVencimento(dia) {
  const seguinte = somarMeses(mesDeHoje(), 1);
  if (!dia || dia > 31) return vencimento({ dia: diaDaData(hoje()) }, seguinte);
  const nesteMes = vencimento({ dia }, mesDeHoje());
  return nesteMes > hoje() ? nesteMes : vencimento({ dia }, seguinte);
}

// Serve para criar e para editar. A data é sempre a da primeira parcela que não foi
// paga antes do cadastro.
function abrirCompra(compra = {}) {
  const editando = Boolean(acharConta(compra.id));
  idEmEdicao = editando ? compra.id : null;
  valorDigitado = 'total';
  dataOriginal = editando ? dataDaCompra(compra, compra.jaPagas) : '';

  elemento('compra-titulo').textContent = editando ? 'Editar compra' : 'Compra parcelada';
  elemento('compra-nome').value = compra.nome || '';
  elemento('compra-total').value = compra.total ? semCifrao(compra.total) : '';
  elemento('compra-parcelas').value = compra.parcelas || '';
  elemento('compra-pagas').value = compra.jaPagas || 0;
  elemento('compra-data').value = dataOriginal || proximoVencimento(compra.dia);
  elemento('compra-pagamento').value = compra.pagamento || 'Crédito';
  preencherCategorias('compra-categoria', 'gasto', compra.categoria || 'Outros');
  elemento('compra-categoria').dataset.escolhida = compra.categoria && compra.categoria !== 'Outros' ? 'sim' : '';
  elemento('compra-excluir').hidden = !editando;
  elemento('compra-erro').textContent = '';
  calcularCompra();

  elemento('janela-compra').showModal();
  if (!compra.nome) elemento('compra-nome').focus();
  else if (!compra.total) elemento('compra-total').focus();
}

const dataDaCompra = (compra, jaPagas) => vencimento(compra, mesDaParcela(compra, jaPagas + 1));

function lerFormularioDaCompra() {
  const parcelas = lerInteiro('compra-parcelas');
  const jaPagas = lerInteiro('compra-pagas');
  const digitado = lerDinheiro(elemento(`compra-${valorDigitado}`).value);
  const certo = Number.isInteger(parcelas) && parcelas >= 2 && parcelas <= 420;
  const total = valorDigitado === 'total' || !certo ? digitado : digitado * parcelas;
  return { parcelas: certo ? parcelas : 0, jaPagas, total, valor: certo ? dividir(total, parcelas) : 0 };
}

// Preenche o campo que a pessoa não digitou e mostra como a compra vai ficar
function calcularCompra() {
  const { parcelas, jaPagas, total, valor } = lerFormularioDaCompra();
  const data = elemento('compra-data').value;
  const pagas = Number.isInteger(jaPagas) && jaPagas >= 0 ? jaPagas : 0;

  if (parcelas && valorDigitado === 'total') elemento('compra-valor').value = valor ? semCifrao(valor) : '';
  if (parcelas && valorDigitado === 'valor') elemento('compra-total').value = total ? semCifrao(total) : '';
  elemento('compra-rotulo-data').textContent = `Vencimento da ${Math.min(pagas + 1, parcelas || Infinity)}ª`;

  let resumo = '';
  if (valor && data && pagas < parcelas) {
    const faltam = parcelas - pagas;
    const ultimo = somarMeses(data.slice(0, 7), faltam - 1);
    resumo = `Faltam ${faltam} de ${parcelas}. Termina em ${nomeDoMes(ultimo)} de ${ultimo.slice(0, 4)}.`;
  }
  elemento('compra-resumo').textContent = resumo;
}

// Ao editar, mudar "quantas já paguei" leva a data junto, para o calendário não andar
function acompanharPagas() {
  const compra = acharConta(idEmEdicao);
  const jaPagas = lerInteiro('compra-pagas');
  if (compra && jaPagas >= 0 && jaPagas < compra.parcelas && elemento('compra-data').value === dataOriginal) {
    dataOriginal = dataDaCompra(compra, jaPagas);
    elemento('compra-data').value = dataOriginal;
  }
  calcularCompra();
}

function conferirCompra(compra, data) {
  if (!compra.nome) return 'Diga o que você comprou.';
  if (!compra.parcelas) return 'Digite a quantidade de parcelas, de 2 a 420.';
  if (!compra.valor) return 'Digite o valor total ou o da parcela.';
  if (!Number.isInteger(compra.jaPagas) || compra.jaPagas < 0 || compra.jaPagas > compra.parcelas) return 'Confira quantas você já pagou.';
  if (!data) return 'Escolha a data do vencimento.';

  const marcadas = estado.dados.lancamentos.filter((item) => item.contaId === compra.id).map((item) => item.parcela);
  if (Math.max(0, ...marcadas) > compra.parcelas) return `Você já marcou a ${Math.max(...marcadas)}ª parcela como paga.`;
  return '';
}

function salvarCompra(evento) {
  evento.preventDefault();
  if (!elemento('janela-compra').open) return; // toque repetido

  const { parcelas, jaPagas, total, valor } = lerFormularioDaCompra();
  const data = elemento('compra-data').value;
  const anterior = acharConta(idEmEdicao);
  const item = {
    id: idEmEdicao || criarId(),
    nome: elemento('compra-nome').value.trim(),
    valor,
    total,
    parcelas,
    jaPagas,
    // Quem vence dia 31 continua no 31, mesmo que a data mostrada seja 28 de fevereiro
    dia: anterior && data === dataOriginal ? anterior.dia : diaDaData(data),
    categoria: lerCategoria('compra-categoria'),
    pagamento: elemento('compra-pagamento').value,
  };

  const erro = conferirCompra(item, data);
  if (erro) {
    elemento('compra-erro').textContent = erro;
    return;
  }

  item.inicio = somarMeses(data.slice(0, 7), -jaPagas);
  elemento('janela-compra').close();
  alterar(idEmEdicao ? 'Compra atualizada' : `${item.nome} em ${parcelas}x de ${emReais(valor)}`, { acao: 'salvar-conta', item });
}

function salvarFrase(evento) {
  evento.preventDefault();

  const compra = lerCompraParcelada(elemento('frase').value);
  if (compra) {
    elemento('frase').value = '';
    abrirCompra(compra);
    return;
  }

  const item = lerFrase(elemento('frase').value);
  if (!item) {
    mostrarAviso('Faltou o valor. Tente: gasolina 60 pix');
    return;
  }

  elemento('frase').value = '';
  estado.mes = mesDeHoje();
  alterar(`${item.nome}, ${emReais(item.valor)} em ${item.categoria}`, { acao: 'salvar-lancamento', item });
}

// Pagar cria o gasto do mês. Tocar de novo desfaz o pagamento.
function alternarPagamento(id) {
  const conta = contasDoMes(estado.mes).find((existente) => existente.id === id);
  const pagamento = pagamentoDaConta(conta, estado.mes);

  if (pagamento && !pagamento.id) {
    mostrarAviso('Essa parcela já estava paga no cadastro. Toque no nome para mudar.');
    return;
  }
  if (pagamento) {
    alterar(`${conta.nome} voltou para em aberto`, { acao: 'excluir-lancamento', id: pagamento.id });
    return;
  }

  if (ehParcelada(conta)) pagarParcela(acharConta(id), conta.numero);
  else alterar(`${conta.nome} paga`, montarPagamento(conta, estado.mes, conta.numero && { parcela: 1 }));
}

// Pago no próprio mês, vale a data de hoje. Nos outros, a do vencimento.
function montarPagamento(conta, mes, outrosDados) {
  return {
    acao: 'salvar-lancamento',
    item: {
      id: criarId(),
      tipo: 'gasto',
      nome: conta.nome,
      valor: conta.valor,
      categoria: conta.categoria,
      pagamento: conta.pagamento || 'Pix',
      data: mes === mesDeHoje() ? hoje() : vencimento(conta, mes),
      contaId: conta.id,
      ...outrosDados,
    },
  };
}

function pagarParcela(compra, numero) {
  const faltam = situacaoDaCompra(compra, estado.dados.lancamentos).faltam - 1;
  const recado = faltam ? `Faltam ${faltam} de ${compra.parcelas}`.replace(/^Faltam 1 /, 'Falta 1 ') : 'Compra quitada!';

  alterar(`${numero}ª parcela paga. ${recado}`, montarPagamento(compra, mesDaParcela(compra, numero), {
    nome: `${compra.nome} (${numero}/${compra.parcelas})`,
    valor: valorDaParcela(compra, numero),
    pagamento: compra.pagamento,
    parcela: numero,
  }));
}

// --- Campos da tela Reserva, que calculam enquanto a pessoa digita ---

const camposDeAjuste = document.querySelectorAll('[data-ajuste]');
const NAO_SAO_DINHEIRO = ['mesesDeProtecao', 'imposto'];

function preencherAjustes() {
  for (const campo of camposDeAjuste) {
    const nome = campo.dataset.ajuste;
    const valor = estado.dados.ajustes[nome];
    campo.value = NAO_SAO_DINHEIRO.includes(nome) ? String(valor).replace('.', ',') : semCifrao(valor);
  }
}

function calcularAjuste({ target: campo }) {
  const nome = campo.dataset.ajuste;
  const numero = Math.max(0, parseFloat(campo.value.replace(',', '.')) || 0);

  if (nome === 'mesesDeProtecao') estado.dados.ajustes[nome] = Math.round(numero);
  else if (nome === 'imposto') estado.dados.ajustes[nome] = Math.min(100, numero);
  else estado.dados.ajustes[nome] = lerDinheiro(campo.value);

  desenharReserva();
}

// Ao sair do campo, arruma o formato e grava
async function gravarAjustes() {
  preencherAjustes();
  desenharTudo();
  try {
    await enviar({ acao: 'salvar-ajustes', item: { ...estado.dados.ajustes } });
  } catch (erro) {
    avisarErro(erro);
  }
}


/* 5. CLIQUES E FORMULÁRIOS
   Cada botão diz o que faz em data-acao, e a lista abaixo responde. */

const ACOES = {
  'modo-acesso': (botao) => escolherModo(botao.dataset.modo),

  'ver-senha': alternarSenha,

  'novo-lancamento': (botao) => abrirLancamento({ tipo: botao.dataset.tipo }),

  'editar-lancamento': (botao) => abrirLancamento(acharLancamento(botao.dataset.id)),

  'excluir-lancamento': () => {
    elemento('janela-lancamento').close();
    alterar('Lançamento excluído', { acao: 'excluir-lancamento', id: idEmEdicao });
  },

  'nova-conta': () => abrirConta(null),

  'editar-conta': (botao) => {
    const conta = acharConta(botao.dataset.id);
    if (ehParcelada(conta)) abrirCompra(conta);
    else abrirConta(conta);
  },

  'nova-compra': () => abrirCompra(),

  // Leva o que já foi digitado em Novo lançamento para a janela de compra
  'parcelar-lancamento': () => {
    const pagamento = elemento('lancamento-pagamento').value;
    elemento('janela-lancamento').close();
    abrirCompra({
      nome: elemento('lancamento-nome').value.trim(),
      total: lerDinheiro(elemento('lancamento-valor').value),
      categoria: lerCategoria('lancamento-categoria'),
      pagamento: pagamento === PAGAMENTOS[0] ? 'Crédito' : pagamento,
    });
  },

  'excluir-compra': () => {
    elemento('janela-compra').close();
    alterar('Compra excluída', { acao: 'excluir-conta', id: idEmEdicao });
  },

  // A lixeira da lista. O aviso que aparece embaixo permite desfazer.
  'apagar-conta': (botao) => {
    const { id, nome } = acharConta(botao.dataset.id);
    alterar(`${nome} excluída`, { acao: 'excluir-conta', id });
  },

  'pagar-parcela': (botao) => {
    const compra = acharConta(botao.dataset.id);
    pagarParcela(compra, situacaoDaCompra(compra, estado.dados.lancamentos).proxima);
  },

  'excluir-conta': () => {
    elemento('janela-conta').close();
    alterar('Conta excluída', { acao: 'excluir-conta', id: idEmEdicao });
  },

  'pagar-conta': (botao) => alternarPagamento(botao.dataset.id),

  'fechar-janela': (botao) => botao.closest('dialog').close(),

  'mudar-mes': (botao) => {
    estado.mes = somarMeses(estado.mes, Number(botao.dataset.passo));
    desenharTudo();
  },

  'usar-frase': (botao) => {
    elemento('frase').value = botao.textContent;
    elemento('frase').focus();
  },

  // Leva para a tela Gastos já com a categoria escolhida
  'filtrar-categoria': (botao) => {
    elemento('filtro-busca').value = '';
    elemento('filtro-pagamento').value = '';
    elemento('filtro-categoria').value = botao.dataset.categoria;
    location.hash = 'gastos';
  },

  'ir-para-reserva': () => { location.hash = 'reserva'; },

  'abrir-usuario': () => {
    elemento('usuario-nome').textContent = estado.dados.usuario.nome;
    elemento('usuario-email').textContent = estado.dados.usuario.email;
    elemento('janela-usuario').showModal();
  },

  sair,

  atualizar,

  'tentar-de-novo': () => location.reload(),

  desfazer,
};

// Um toque duplo sem querer não pode pagar duas parcelas
let ultimoPagamento = -Infinity;

function foiToqueDuplo(acao, momento) {
  if (acao !== 'pagar-conta' && acao !== 'pagar-parcela') return false;
  const repetido = momento - ultimoPagamento < 700;
  if (!repetido) ultimoPagamento = momento;
  return repetido;
}

document.addEventListener('click', (evento) => {
  const botao = evento.target.closest('[data-acao]');
  if (botao && !foiToqueDuplo(botao.dataset.acao, evento.timeStamp)) ACOES[botao.dataset.acao](botao);
});

elemento('form-acesso').addEventListener('submit', enviarAcesso);
elemento('form-frase').addEventListener('submit', salvarFrase);
elemento('form-lancamento').addEventListener('submit', salvarLancamento);
elemento('form-conta').addEventListener('submit', salvarConta);
elemento('form-compra').addEventListener('submit', salvarCompra);

for (const campo of ['total', 'valor']) {
  elemento(`compra-${campo}`).addEventListener('input', () => {
    valorDigitado = campo;
    calcularCompra();
  });
}
elemento('compra-parcelas').addEventListener('input', calcularCompra);

for (const janela of ['lancamento', 'conta', 'compra']) {
  const campo = elemento(`${janela}-categoria`);
  campo.addEventListener('change', () => {
    const nova = elemento(`${janela}-categoria-nova`);
    campo.dataset.escolhida = 'sim';
    nova.hidden = campo.value !== CRIAR_CATEGORIA;
    if (!nova.hidden) nova.focus();
  });
}
for (const janela of ['conta', 'compra']) {
  elemento(`${janela}-nome`).addEventListener('input', () => sugerirCategoria(janela));
}
elemento('conta-data').addEventListener('input', sugerirPaga);
for (const opcao of document.querySelectorAll('input[name="vez"]')) {
  opcao.addEventListener('change', () => (vezEscolhida() === 'parcelada' ? trocarParaCompra() : ajustarConta()));
}
elemento('compra-data').addEventListener('input', calcularCompra);
elemento('compra-pagas').addEventListener('input', acompanharPagas);

for (const opcao of document.querySelectorAll('input[name="tipo"]')) {
  opcao.addEventListener('change', () => {
    ajustarCategorias();
    mostrarParcelar();
  });
}

for (const filtro of ['busca', 'categoria', 'pagamento']) {
  elemento(`filtro-${filtro}`).addEventListener('input', desenharLancamentos);
}

for (const campo of camposDeAjuste) {
  campo.addEventListener('input', calcularAjuste);
  campo.addEventListener('change', gravarAjustes);
}


/* 6. INÍCIO DE TUDO */

function preencherListas() {
  elemento('filtro-pagamento').innerHTML = montarOpcoes(PAGAMENTOS, 'Todos');
  elemento('lancamento-pagamento').innerHTML = montarOpcoes(PAGAMENTOS);
  elemento('conta-pagamento').innerHTML = montarOpcoes(PAGAMENTOS);
  elemento('compra-pagamento').innerHTML = montarOpcoes(PAGAMENTOS);
}

// O endereço decide a tela: #contas abre Contas
function abrirTelaDoEndereco() {
  const pedida = location.hash.slice(1);
  if (pedida.startsWith('anotar=')) {
    receberCompartilhado(pedida.slice('anotar='.length));
    return;
  }
  estado.tela = TELAS.includes(pedida) ? pedida : 'inicio';
  if (!estado.dados) return;
  desenharTudo();
  scrollTo(0, 0);
}

// O aplicativo Android abre #anotar=texto quando alguém compartilha um comprovante com ele.
// Nada é gravado direto: a janela abre preenchida, para a pessoa conferir.
let compartilhado = '';

function receberCompartilhado(textoCodificado) {
  try {
    compartilhado = decodeURIComponent(textoCodificado);
  } catch {
    compartilhado = '';
  }
  history.replaceState(null, '', '#inicio');
  estado.tela = 'inicio';
  if (estado.dados) conferirCompartilhado();
}

function conferirCompartilhado() {
  if (!compartilhado) return;
  const item = lerFrase(compartilhado);
  compartilhado = '';
  desenharTudo();
  if (item) abrirLancamento(item);
  else mostrarAviso('Não achei um valor nesse texto. Anote pelo botão +.');
}

async function abrirPainel() {
  await buscarDados();
  preencherAjustes();
  mostrarSomente('painel');
  abrirTelaDoEndereco();
  conferirCompartilhado();
}

// Ao voltar para o app: acerta as datas e busca o que mudou em outro aparelho.
// Não mexe em nada enquanto a pessoa está preenchendo algo ou há mudança sendo enviada.
const estaOcupado = () => !estado.dados || naFila > 0
  || document.querySelector('dialog[open]') || document.activeElement?.matches('[data-ajuste]');

async function sincronizar() {
  if (document.hidden || estaOcupado()) return;
  desenharTudo();
  if (Date.now() - ultimaBusca < 30_000) return;
  ultimaBusca = Date.now();

  try {
    const dados = await pedir('dados');
    if (estaOcupado()) return;

    // Saiu versão nova do site enquanto esta estava aberta
    const { versao } = document.documentElement.dataset;
    if (versao && dados.versao && dados.versao !== versao) {
      location.reload();
      return;
    }
    receberDados(dados);
    preencherAjustes();
    desenharTudo();
  } catch (erro) {
    if (erro.codigo === 401) mostrarPorta();
  }
}

document.addEventListener('visibilitychange', sincronizar);
addEventListener('focus', sincronizar); // no computador, trocar de janela

// Na conta de casal, com a tela aberta, busca o que o par lançou a cada minuto.
// Para depois de 10 minutos sem uso, para não ocupar o servidor à toa.
let ultimoUso = Date.now();
for (const evento of ['pointerdown', 'keydown', 'focus']) {
  addEventListener(evento, () => { ultimoUso = Date.now(); });
}
setInterval(() => {
  if (estado.dados?.usuario.par && Date.now() - ultimoUso < 600_000) sincronizar();
}, 60_000);

preencherListas();
addEventListener('hashchange', abrirTelaDoEndereco);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');

if (location.hash.startsWith('#anotar=')) abrirTelaDoEndereco();

abrirPainel().catch(tratarAbertura);
