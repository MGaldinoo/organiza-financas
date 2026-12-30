-- ============================================================
-- ORGANIZA FINANÇAS: tabelas do banco (Postgres, no Neon)
--
-- Todo dinheiro é guardado em centavos: R$ 25,00 = 2500.
-- A coluna "dono" separa os dados: cada conta só vê os seus.
-- Pode rodar este arquivo de novo sem perder nada.
-- ============================================================

-- Quem usa o painel
CREATE TABLE IF NOT EXISTS usuarios (
  id          serial PRIMARY KEY,
  nome        text NOT NULL,
  email       text NOT NULL UNIQUE,
  senha       text NOT NULL,                       -- embaralhada, nunca a original
  dono        text NOT NULL UNIQUE,                -- marca tudo o que esta conta grava
  criado_em   timestamptz NOT NULL DEFAULT now()
);

-- Aparelhos que estão com a conta aberta
CREATE TABLE IF NOT EXISTS sessoes (
  codigo      text PRIMARY KEY,                    -- também embaralhado
  usuario_id  integer NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  expira_em   timestamptz NOT NULL
);

-- Tentativas recentes, para travar quem fica chutando senhas
CREATE TABLE IF NOT EXISTS tentativas (
  chave       text NOT NULL,
  quando      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tentativas_chave ON tentativas (chave, quando);

-- Contas que vencem todo mês
CREATE TABLE IF NOT EXISTS contas (
  dono        text NOT NULL,
  id          text NOT NULL,
  nome        text NOT NULL,
  valor       bigint NOT NULL CHECK (valor > 0),
  dia         integer NOT NULL CHECK (dia BETWEEN 1 AND 31),
  categoria   text NOT NULL,
  PRIMARY KEY (dono, id)
);

-- Tudo o que entrou, saiu ou foi para a reserva
CREATE TABLE IF NOT EXISTS lancamentos (
  dono        text NOT NULL,
  id          text NOT NULL,
  tipo        text NOT NULL CHECK (tipo IN ('gasto', 'entrada', 'guardar', 'retirar')),
  nome        text NOT NULL,
  valor       bigint NOT NULL CHECK (valor > 0),
  data        date NOT NULL,
  categoria   text NOT NULL,
  pagamento   text NOT NULL,
  conta_id    text,                                -- preenchido quando pagou uma conta fixa
  criado_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dono, id)
);

-- Números da tela Reserva
CREATE TABLE IF NOT EXISTS ajustes (
  dono        text PRIMARY KEY,
  valores     jsonb NOT NULL
);
