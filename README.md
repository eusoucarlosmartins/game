# Traffic Architect: Economia Urbana

Jogo de construir estradas para a economia de uma cidade funcionar. Os moradores dos bairros vão trabalhar nas fábricas. Os caminhões levam a produção às lojas. Os clientes vão às compras. Cada viagem bem-sucedida faz o bairro crescer, de casa térrea até torre urbana.

**Jogar:** https://eusoucarlosmartins.github.io/game/

## Como jogar

- **Estrada:** arraste para ligar casas, fábricas e comércios. Fábricas e lojas se ligam pela entrada, embaixo do prédio.
- **Avenida:** arraste sobre uma estrada para deixá-la mais rápida. Toque de novo para mudar o sentido (mão única). No computador, Shift + arrastar define o sentido.
- **Ponte, rotatória, semáforo, ônibus e via expressa:** resolvem o trânsito.
- **Demolir:** devolve o material ao estoque.
- **Verba semanal:** toda semana você escolhe um pacote de material.
- **Árvore tecnológica (🔬):** viagens, cargas e bairros que evoluem geram pontos de pesquisa. Há 5 ramos (Veículos, Indústria, Comércio, Transporte Público e Engenharia), com 3 níveis cada.
- **Modos de jogo:**
  - **Carreira:** perde se uma loja colapsar.
  - **Criativo:** estoque infinito.
  - **Cenários:** metas específicas.

### Controles

| | Computador | Celular |
|---|---|---|
| Construir | arrastar com o botão esquerdo | arrastar com um dedo |
| Demolir | botão direito | ferramenta Demolir |
| Mover o mapa | botão do meio, espaço + arrastar, setas ou WASD | dois dedos, ou a ferramenta Mover |
| Zoom | roda do mouse, + e − | pinça, botões + e − |
| Inspecionar | clique no prédio ou veículo | toque |

Atalhos: `1`–`9` escolhem a ferramenta; `T` abre a árvore tecnológica; `H` liga o mapa de calor; `S` abre as estatísticas; `R` enquadra o mapa; `Espaço` pausa.

A cidade é salva no aparelho sozinha e volta pelo botão **Continuar cidade**. Se o jogo parecer preso numa versão antiga, abra o endereço com `?limpar=1` no fim: isso apaga o cache e mantém a cidade.

## Desenvolvimento

```bash
npm install
npm run dev        # servidor local
npm test           # testes (vitest)
npm run lint && npm run typecheck
npm run build      # gera dist/
```

O código fica em `src/`. Todas as posições são medidas em células da grade:

| Arquivo | O que faz |
|---|---|
| `config.js` | tabelas do jogo |
| `state.js` | estado da partida e eventos |
| `grid.js` | terreno e ocupação |
| `roads.js` | grafo viário |
| `pathfind.js` | A* com fila de prioridade e cache |
| `zones.js` | bairros, fábricas e comércios |
| `vehicles.js` | carros, caminhões e ônibus |
| `transit.js` | linhas de ônibus |
| `sim.js` | economia, semanas, derrota e metas |
| `tech.js` | árvore tecnológica |
| `setup.js` | começo da partida e verba semanal |
| `save.js` | salvar e continuar |
| `camera.js`, `input.js`, `render.js` | tela, gestos e desenho |
| `ui.js`, `main.js` | interface e laço do jogo |

Cada push em `main` publica o jogo no GitHub Pages. A versão anterior do jogo (Tapuia) está guardada no branch `backup/tapuia-2026-12`.
