# Versões

O número que o jogador vê fica em `versoes.json` e tem três partes, como `0.9.0`:

- **último número** (0.9.1): correção ou ajuste;
- **número do meio** (0.10.0): novidade, como um modo ou uma tela nova;
- **primeiro número** (1.0.0): o lançamento na loja; depois, só uma mudança muito grande.

Antes do lançamento tudo começa com 0. Toda publicação aumenta um desses números e também o contador
`jogos-vN` de `public/sw.js`, que não aparece para ninguém: é ele que avisa o aparelho que há atualização.
Na loja, `versionCode` (em `app/android/app/build.gradle`) faz o mesmo papel e sobe 1 a cada envio.

## Engarrafou

### 0.10.0
- Ajuda na fase: +8 asfaltos ou +1 ponte, até 2 vezes por partida.
- Dia perdido do desafio pode ser recuperado no calendário, até 5 por mês.
- Só no aplicativo: Mundo, Carreira, Criativo e Cenários no jogo completo, e anúncio entre fases (tudo de teste por enquanto).

### 0.9.0
- Menos asfalto sobrando em todas as fases e na Carreira.
- Três estrelas separadas: vencer, no tempo e com poucas ruas.
- Desafio do dia fácil, médio e difícil, com calendário do mês e prêmios de cor.
