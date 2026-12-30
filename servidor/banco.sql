-- ============================================================
-- ORGANIZA FINANÇAS: tabelas do banco (Postgres, no Neon)
--
-- Todo dinheiro é guardado em centavos: R$ 25,00 = 2500.
-- Pode rodar este arquivo de novo sem perder nada.
-- ============================================================

-- As duas pessoas da casa
CREATE TABLE IF NOT EXISTS usuarios (
  id          serial PRIMARY KEY,
  nome        text NOT NULL,
  senha       text NOT NULL,                       -- embaralhada, nunca a original
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_nome ON usuarios (lower(nome));

-- Aparelhos que estão com a conta aberta
CREATE TABLE IF NOT EXISTS sessoes (
  codigo      text PRIMARY KEY,                    -- também embaralhado
  usuario_id  integer NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  expira_em   timestamptz NOT NULL
);

-- Senhas erradas, para travar quem fica tentando adivinhar
CREATE TABLE IF NOT EXISTS tentativas (
  chave       text NOT NULL,
  quando      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tentativas_chave ON tentativas (chave, quando);

-- Contas que vencem todo mês
CREATE TABLE IF NOT EXISTS contas (
  id          text PRIMARY KEY,
  nome        text NOT NULL,
  valor       bigint NOT NULL CHECK (valor > 0),
  dia         integer NOT NULL CHECK (dia BETWEEN 1 AND 31),
  categoria   text NOT NULL
);

-- Tudo o que entrou, saiu ou foi para a reserva
CREATE TABLE IF NOT EXISTS lancamentos (
  id          text PRIMARY KEY,
  tipo        text NOT NULL CHECK (tipo IN ('gasto', 'entrada', 'guardar', 'retirar')),
  nome        text NOT NULL,
  valor       bigint NOT NULL CHECK (valor > 0),
  data        date NOT NULL,
  categoria   text NOT NULL,
  pagamento   text NOT NULL,
  usuario_id  integer NOT NULL REFERENCES usuarios (id),
  conta_id    text,                                -- preenchido quando pagou uma conta fixa
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lancamentos_data ON lancamentos (data);

-- Números da tela Reserva. É uma linha só, dividida pela casa.
CREATE TABLE IF NOT EXISTS ajustes (
  id          integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  valores     jsonb NOT NULL
);
