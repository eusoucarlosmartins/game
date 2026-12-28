// long-phases.js — ato IV: fases longas, em etapas, numa cidade só que vai crescendo.
// As metas de cada etapa são contadas desde o começo da partida.
const base = { hidden: false, startLike: /** @type {const} */ ('career'), grow: true, weekly: true, orders: true, factories: [], supermarkets: [], malls: [], homes: [], paths: [] };
const none = { goods: 0, sales: 0, pop: 0, maxCongestion: 100, minBusShare: 0, collapse: true, demand: 0.8 };

/** @type {import('./config.js').Scenario[]} */
export const LONG_SCENARIOS = [
  {
    ...base, orders: false, id: 'l_plan', name: 'Cidade Planejada', map: 'random', seed: 4141, size: 'medium', par: 720,
    desc: 'Fase longa · 3 etapas. Pinte as áreas e decida onde a cidade cresce.',
    brief: 'Agora é você quem decide onde cada coisa nasce. Com a ferramenta Zonear, pinte áreas residenciais, industriais e comerciais: os prédios novos procuram a área deles.',
    goal: { ...none, planned: 16, pop: 620, sales: 260 },
    inventory: { road: 50, avenue: 6, bridge: 3, roundabout: 2, light: 2, bus: 1, motorway: 0 },
    stages: [
      { name: 'O plano', text: 'Pinte pelo menos uma área de cada tipo, com 3 quadrados ou mais de largura, e espere 3 prédios nascerem nelas.', goal: { planned: 3 }, reward: { road: 24, avenue: 4 } },
      { name: 'Bairros em ordem', text: 'Mantenha indústria e comércio perto, sem misturar o trânsito das casas com o dos caminhões.', goal: { planned: 9, pop: 300, sales: 90 }, reward: { road: 30, bus: 1, roundabout: 1 } },
      { name: 'Cidade modelo', text: 'Continue pintando áreas livres para a cidade não parar de crescer.', goal: { planned: 16, pop: 620, sales: 260 } },
    ],
  },
  {
    ...base, id: 'l_fleet', name: 'Frota na Rua', map: 'random', seed: 5252, size: 'medium', par: 840,
    desc: 'Fase longa · 3 etapas. Abra transportadoras e atenda pedidos com prazo.',
    brief: 'Um caminhão por fábrica não dá conta. Com a ferramenta Frota, abra uma transportadora: ela tem 2 caminhões que buscam carga em qualquer fábrica e levam para a loja que mais precisa.',
    goal: { ...none, fleet: 170, sales: 300, orders: 5 },
    inventory: { road: 50, avenue: 6, bridge: 3, roundabout: 2, light: 2, bus: 1, motorway: 0, depot: 1 },
    stages: [
      { name: 'Primeira transportadora', text: 'Construa a transportadora perto das fábricas e ligue a entrada dela à rua.', goal: { fleet: 12 }, reward: { road: 24, avenue: 4 } },
      { name: 'Pedidos na mesa', text: 'As lojas começam a encomendar cargas grandes com prazo. O pedido aparece em cima da loja.', goal: { fleet: 60, orders: 2, sales: 100 }, reward: { road: 30, depot: 1, bridge: 1 } },
      { name: 'Frota completa', text: 'Mais uma transportadora no estoque: escolha bem o lugar.', goal: { fleet: 170, orders: 5, sales: 300 } },
    ],
  },
  {
    ...base, id: 'l_farm', name: 'Da Roça à Prateleira', map: 'random', seed: 6363, size: 'medium', par: 900, chain: 2,
    desc: 'Fase longa · 3 etapas. Sem matéria-prima da fazenda, a fábrica para.',
    brief: 'Nesta região a fábrica só trabalha com matéria-prima. O caminhão verde sai da fazenda, abastece a fábrica, e de lá a carga segue para a loja. Ligue as três pontas.',
    goal: { ...none, raw: 130, goods: 280, sales: 260 },
    inventory: { road: 60, avenue: 6, bridge: 4, roundabout: 2, light: 2, bus: 1, motorway: 0, depot: 0 },
    stages: [
      { name: 'Primeira colheita', text: 'Ligue a fazenda à fábrica antes de tudo: cada caixa colhida vira 2 cargas.', goal: { raw: 12, goods: 16, demand: 0.6 }, reward: { road: 26, avenue: 4 } },
      { name: 'Safra cheia', text: 'Cada fábrica nova precisa da própria fazenda. Um caminho direto evita que a colheita trave no trânsito.', goal: { raw: 55, goods: 110, sales: 100, demand: 0.65 }, reward: { road: 30, depot: 1, bridge: 1 } },
      { name: 'Mesa farta', text: 'A região inteira depende das suas estradas.', goal: { raw: 130, goods: 280, sales: 260, demand: 0.7 } },
    ],
  },
  {
    ...base, id: 'l_season', name: 'Temporada de Entregas', map: 'bay', size: 'large', par: 1140, events: true,
    desc: 'Fase longa · 4 etapas. Pedidos, chuva, greve e batidas na baía.',
    brief: 'É alta temporada na baía. Os pedidos não param, e o tempo também não ajuda. Tenha pontes de reserva, frota e rotas alternativas.',
    goal: { ...none, orders: 7, sales: 380, pop: 650 },
    inventory: { road: 60, avenue: 8, bridge: 5, roundabout: 2, light: 2, bus: 2, motorway: 1, depot: 1 },
    stages: [
      { name: 'Abrem-se as portas', text: 'Ligue a cidade e atenda o primeiro pedido.', goal: { orders: 1, sales: 25 }, reward: { road: 24, bridge: 1 } },
      { name: 'Movimento de feriado', text: 'Mais lojas, mais pedidos. Cuide das filas.', goal: { orders: 3, sales: 90, pop: 250 }, reward: { road: 30, avenue: 4, bus: 1 } },
      { name: 'Tempo fechado', text: 'Chuva alaga a beira da água. Um caminho pelo interior salva a entrega.', goal: { orders: 5, sales: 180, pop: 400, demand: 0.7 }, reward: { road: 30, bridge: 2, depot: 1 } },
      { name: 'Fim de temporada', text: 'Última arrancada!', goal: { orders: 7, sales: 380, pop: 650, demand: 0.7 } },
    ],
  },
  {
    ...base, id: 'l_region', name: 'Grande Região', map: 'random', seed: 8585, size: 'large', par: 1260, events: true, chain: 2,
    desc: 'Fase longa · 5 etapas. Tudo junto: o verdadeiro final.',
    brief: 'Fazendas, fábricas, frota, bairros planejados e pedidos, tudo na mesma região. Vá etapa por etapa: cada uma entrega material para a próxima.',
    goal: { ...none, sales: 650, pop: 1100, orders: 9, fleet: 120, raw: 260 },
    inventory: { road: 70, avenue: 8, bridge: 5, roundabout: 3, light: 3, bus: 2, motorway: 1, depot: 0 },
    stages: [
      { name: 'Raízes', text: 'Ligue a fazenda, a fábrica, o mercado e as casas.', goal: { raw: 12, sales: 20 }, reward: { road: 26, depot: 1 } },
      { name: 'Vila que cresce', text: 'Pinte as áreas para cada prédio nascer no lugar certo e abra a sua transportadora.', goal: { planned: 5, fleet: 15, pop: 260, sales: 80 }, reward: { road: 34, avenue: 5, bridge: 1 } },
      { name: 'Polo regional', text: 'As lojas pedem cargas grandes. Fábricas e fazendas precisam andar juntas.', goal: { orders: 4, raw: 80, sales: 190, pop: 450 }, reward: { road: 34, bus: 1, depot: 1 } },
      { name: 'Metrópole do campo', text: 'Separe o caminho dos caminhões do caminho das casas.', goal: { orders: 6, fleet: 60, sales: 330, pop: 680 }, reward: { road: 40, motorway: 1, bridge: 1, avenue: 5 } },
      { name: 'Capital da região', text: 'A última etapa. Capriche!', goal: { orders: 9, fleet: 120, raw: 260, sales: 650, pop: 1100 } },
    ],
  },
];
