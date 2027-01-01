# Jogos do Carlos — como trabalhar neste projeto

Responda em português, curto e sem termos técnicos. Jogos para navegador (iPhone/Safari e computador) em https://eusoucarlosmartins.github.io/game/.

## Regras que não mudam
- **Publicar só com o ok do Carlos, a cada versão.** Publicar é enviar para `main`. O ok de uma versão não vale para a próxima.
- Nada é pago, apagado ou enviado para fora sem aprovação. Senhas e chaves nunca no chat nem no repositório (`.jks`, `keystore.properties`, `.apk`, `.aab`).
- Código de terceiros só depois de revisado. Sem marcas nem personagens reais.
- Diga sempre o que não foi testado.

## Onde fica cada coisa
- `trafego/` (página) e `src/` (código): Engarrafou. `app/`: o aplicativo Android dele; veja `app/PUBLICAR.md`.
- `tempestade/`, `chupao/`, `freada/`, `futebol/`, `fabrica/`, `tampinha/`, `taco/`: os outros jogos, cada um com `src/` e `tests/`.
- `comum/`: palco 3D, enfeites e bonecos compartilhados. `index.html` e `hub/`: tela inicial.
- No Engarrafou, cadeado, anúncio e compra só existem no aplicativo (`src/offers.js`); o site fica aberto. `/trafego/?loja` imita o aplicativo.

## Padrão visual
- 3D com three.js, aproveitando `comum/cena.js`; `tempestade/` é a referência de qualidade.
- Sol com sombras suaves, luz e reflexos do céu, neblina e poeira no ar, ajuste de cor no final.
- Objetos detalhados e proporcionais entre si; materiais que pareçam reais; câmera suave.
- Qualidade automática, para rodar liso no iPhone.
- Física que faça sentido: nada atravessa parede nem entra dentro de outro objeto.
- Botões grandes para o dedo, sem zoom acidental, tema claro e escuro, tela em pé e deitada. Progresso salvo no aparelho.

## Rotina de cada atualização
1. Programar e escrever testes das regras novas.
2. `npx tsc --noEmit -p .`, `npm run lint`, `npm run build` e `npx vitest run <pasta>` (Engarrafou: `tests/`).
3. Tirar fotos em tela de celular e de computador, comparar com a referência, listar os defeitos e corrigir. Em visual novo, repetir pelo menos 3 vezes.
4. Abrir também no motor do Safari (WebKit), além do Chrome.
5. Pedir revisão a um agente separado de quem fez. Nota mínima 8 de 10; abaixo disso, corrigir e revisar de novo.
6. Subir a versão (abaixo), resumir para o Carlos e pedir o ok.
7. Depois de publicar, conferir a página no ar.

## Versões
Regras e histórico em `VERSOES.md`; número visível em `versoes.json`. Último número: correção. Do meio: novidade. 1.0.0: lançamento na loja. Cada publicação também sobe o contador `jogos-vN` em `public/sw.js`, que faz os aparelhos baixarem a versão nova.
