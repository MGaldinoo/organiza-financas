-- ============================================================
-- ORGANIZA FINANÇAS: tabelas do banco (Postgres, no Neon)
--
-- Todo dinheiro é guardado em centavos: R$ 25,00 = 2500.
-- A coluna "aparelho" separa os dados: cada um só vê os seus.
-- Pode rodar este arquivo de novo sem perder nada.
-- ============================================================

-- Contas que vencem todo mês
CREATE TABLE IF NOT EXISTS contas (
  aparelho    text NOT NULL,
  id          text NOT NULL,
  nome        text NOT NULL,
  valor       bigint NOT NULL CHECK (valor > 0),
  dia         integer NOT NULL CHECK (dia BETWEEN 1 AND 31),
  categoria   text NOT NULL,
  PRIMARY KEY (aparelho, id)
);

-- Tudo o que entrou, saiu ou foi para a reserva
CREATE TABLE IF NOT EXISTS lancamentos (
  aparelho    text NOT NULL,
  id          text NOT NULL,
  tipo        text NOT NULL CHECK (tipo IN ('gasto', 'entrada', 'guardar', 'retirar')),
  nome        text NOT NULL,
  valor       bigint NOT NULL CHECK (valor > 0),
  data        date NOT NULL,
  categoria   text NOT NULL,
  pagamento   text NOT NULL,
  conta_id    text,                                -- preenchido quando pagou uma conta fixa
  criado_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aparelho, id)
);

-- Números da tela Reserva
CREATE TABLE IF NOT EXISTS ajustes (
  aparelho    text PRIMARY KEY,
  valores     jsonb NOT NULL
);
