# Organiza Finanças

Controle de gastos, contas, reserva de emergência e transição de CLT para PJ, feito para um casal.

**No ar:** https://br-summer-term-bl6484ax-financas.compute.c-17.us-east-1.aws.neon.tech

## O que faz

- Anota um gasto por frase: `gasolina 60 pix` vira valor, categoria e forma de pagamento.
- Mostra para onde foi o dinheiro, mês a mês.
- Controla as contas fixas, com calendário de vencimentos.
- Acompanha a reserva de emergência e a meta.
- Calcula quanto dá para se pagar por mês como PJ, com férias e 13º.
- Tem uma conta para cada pessoa da casa, com os mesmos dados nos dois celulares.
- No Android, recebe o texto de comprovantes pelo botão Compartilhar.

## Pastas

| Pasta | O que tem |
| --- | --- |
| `site/` | HTML, CSS e JavaScript da página |
| `servidor/` | Login, gravação dos dados e tabelas do banco |
| `android/` | Aplicativo Android e o script que gera o APK |
| `testes/` | Roda tudo no computador, com um banco de mentira |

## Rodar no computador

```bash
npm install --no-save @electric-sql/pglite
node testes/local.mjs
```

Abra http://localhost:8080. O código de convite é `TESTE`.

## Publicar

Cada envio para a `main` publica sozinho no Neon. Só precisa do segredo `NEON_API_KEY` em
*Settings > Secrets and variables > Actions*.

## Segurança

- São no máximo duas contas, criadas com código de convite.
- As senhas são embaralhadas com scrypt. Ninguém consegue ler a original.
- Oito senhas erradas travam a entrada por 15 minutos.
- O login fica em cookie que o JavaScript não alcança.
- A chave que assina o APK **não** fica neste repositório. Sem ela não dá para atualizar o aplicativo.
