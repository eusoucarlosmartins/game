// brasil.js — Volta pelo Brasil: 20 cidades em 5 atos, do Sul até São Paulo. Cada uma
// é uma fase longa em etapas, com um terreno inspirado no lugar e um problema próprio.

/** @typedef {import('./config.js').Scenario} Scenario */
/** @typedef {NonNullable<Scenario['stages']>[number]} Stage */
/** @param {number} road @param {number} bridge @param {number} [depot] @param {number} [motorway] @param {number} [avenue] */
const kit = (road, bridge, depot = 0, motorway = 0, avenue = 6) => ({ road, avenue, bridge, roundabout: 2, light: 2, bus: 1, motorway, depot });
/** @param {string} name @param {string} text @param {Stage['goal']} goal @param {Stage['reward']} [reward] @returns {Stage} */
const st = (name, text, goal, reward) => ({ name, text, goal, ...(reward ? { reward } : {}) });
/** Ocorrências com hora marcada: tipo, primeira vez, intervalo e quantas. @param {string} event @param {number} from @param {number} every @param {number} n @param {number} [duration] */
const rep = (event, from, every, n, duration = 45) => Array.from({ length: n }, (_, i) => ({ at: from + i * every, event, duration }));

/** @typedef {{ id: string, name: string, map: string, seed?: number, size?: string, par: number, desc: string, brief: string, kit: Scenario['inventory'], stages: Stage[], chain?: 1 | 2, script?: Scenario['script'], events?: boolean, orders?: boolean }} City */
/** @type {{ id: string, name: string, desc: string, cities: City[] }[]} */
const REGIONS = [
  { id: 'V', name: 'Ato V · Brasil: Sul', desc: 'A volta pelo Brasil começa no frio.', cities: [
    { id: 'b_londrina', name: 'Londrina', map: 'plain', par: 760, chain: 2, kit: kit(55, 0), desc: '☕ Terra do café: sem fazenda, a fábrica para.', brief: 'O café sai da fazenda, passa pela fábrica e chega às lojas. Não há rio, mas a colheita não espera.', stages: [
      st('Primeira colheita', 'Ligue a fazenda à fábrica por um caminho curto.', { raw: 14, goods: 18 }, { road: 24, avenue: 3 }),
      st('Terra roxa', 'Cada fábrica nova pede a própria fazenda.', { raw: 50, goods: 100, sales: 90 }, { road: 28, depot: 1 }),
      st('Capital do café', 'Mantenha a colheita longe do trânsito das casas.', { raw: 105, goods: 220, sales: 210 })] },
    { id: 'b_curitiba', name: 'Curitiba', map: 'random', seed: 2207, par: 700, kit: kit(55, 3), desc: '🌲 A cidade planejada: cada coisa no seu lugar.', brief: 'Curitiba é famosa pelo planejamento. Pinte áreas de casas, comércio e indústria antes de a cidade crescer.', stages: [
      st('O traçado', 'Pinte uma área de cada tipo e espere os prédios.', { planned: 4, sales: 20 }, { road: 24, bus: 1 }),
      st('Eixos da cidade', 'Leve avenidas pelo meio dos bairros.', { planned: 11, pop: 340, sales: 110 }, { road: 28, avenue: 5, bus: 1 }),
      st('Modelo para o país', 'Continue abrindo áreas livres.', { planned: 19, pop: 660, sales: 270 })] },
    { id: 'b_foz', name: 'Foz do Iguaçu', map: 'meet', par: 760, kit: kit(55, 4), desc: '🌊 Dois rios se encontram e as pontes racham.', brief: 'Três margens para ligar, e a ponte pode fechar a qualquer hora. Tenha sempre um segundo caminho.', script: rep('ponte', 170, 190, 4), stages: [
      st('Três margens', 'Escolha bem onde ficam as primeiras pontes.', { sales: 30, pop: 90 }, { road: 24, bridge: 2 }),
      st('Ponte da amizade', 'Uma ponte de reserva salva a semana.', { sales: 120, pop: 300 }, { road: 28, bridge: 2, avenue: 4 }),
      st('Fronteira viva', 'As três margens precisam crescer juntas.', { sales: 270, pop: 580 })] },
    { id: 'b_poa', name: 'Porto Alegre', map: 'coast', seed: 5, par: 840, kit: kit(58, 3, 1), orders: true, script: rep('chuva', 200, 220, 4, 50), desc: '🌧️ À beira do Guaíba, a água sobe.', brief: 'As ruas perto da água alagam quando chove forte. Deixe o caminho dos caminhões longe da margem.', stages: [
      st('Beira do lago', 'Construa longe da água o que não pode parar.', { sales: 35, fleet: 10 }, { road: 26, avenue: 4 }),
      st('Quando a água sobe', 'Ligue os bairros por cima, não só pela orla.', { sales: 130, orders: 2, pop: 320 }, { road: 30, depot: 1, bridge: 1 }),
      st('De pé outra vez', 'A cidade inteira conta com as suas ruas.', { sales: 300, orders: 4, pop: 620 })] },
  ] },
  { id: 'VI', name: 'Ato VI · Brasil: Sudeste', desc: 'Porto, morro e muita gente.', cities: [
    { id: 'b_vitoria', name: 'Vitória', map: 'island', par: 800, kit: kit(52, 7), desc: '🏝️ Uma ilha cheia e o continente em volta.', brief: 'O espaço na ilha é curto. Faça as pontes valerem: cada uma precisa servir a vários prédios.', stages: [
      st('A travessia', 'Ligue a ilha ao continente.', { sales: 30, pop: 90 }, { road: 24, bridge: 3 }),
      st('Dois lados', 'Divida o movimento entre duas travessias.', { sales: 120, pop: 300 }, { road: 28, bridge: 3, motorway: 1 }),
      st('Ilha do mel', 'A via expressa cruza a água sem ocupar a ilha.', { sales: 270, pop: 580 })] },
    { id: 'b_santos', name: 'Santos', map: 'coast', seed: 11, par: 860, kit: kit(58, 3, 1), orders: true, desc: '🚢 O maior porto: carga que não acaba.', brief: 'Aqui o que conta é caminhão cheio. Abra transportadoras e atenda os pedidos no prazo.', stages: [
      st('Abre o portão', 'Ponha a transportadora perto das fábricas.', { fleet: 16, goods: 40 }, { road: 26, avenue: 4 }),
      st('Navio na barra', 'Os pedidos têm prazo: olhe o relógio deles.', { fleet: 75, orders: 3, goods: 150 }, { road: 30, depot: 1, bridge: 1 }),
      st('Porto cheio', 'Avenida só para caminhão faz diferença.', { fleet: 190, orders: 6, goods: 340 })] },
    { id: 'b_bh', name: 'Belo Horizonte', map: 'random', seed: 3108, par: 860, kit: kit(58, 4), script: rep('acidente', 130, 120, 7, 40), desc: '💥 Muita curva, muita batida.', brief: 'As batidas fecham ruas sem avisar. Toque no trecho para liberar e construa rotas paralelas.', stages: [
      st('Contorno', 'Um anel em volta do centro tira carro do meio.', { sales: 40, pop: 120 }, { road: 28, roundabout: 1 }),
      st('Hora de pico', 'Duas rotas para cada lugar importante.', { sales: 150, pop: 370 }, { road: 30, avenue: 5, light: 2 }),
      st('Belo caminho', 'Segure o ritmo mesmo com ruas fechadas.', { sales: 330, pop: 720 })] },
    { id: 'b_rio', name: 'Rio de Janeiro', map: 'bay', par: 960, size: 'large', kit: kit(62, 5, 0, 1), events: true, orders: true, desc: '⛰️ A baía separa tudo, e tudo pode acontecer.', brief: 'Uma grande baía no meio da cidade. Chuva, greve e batida aparecem sem hora marcada.', stages: [
      st('Zona norte, zona sul', 'Comece com duas travessias bem separadas.', { sales: 45, pop: 140 }, { road: 28, bridge: 2 }),
      st('Ponte sobre a baía', 'A via expressa liga as pontas do mapa.', { sales: 160, pop: 400, orders: 2 }, { road: 32, motorway: 1, bus: 1, depot: 1 }),
      st('Cidade maravilhosa', 'Agora é manter tudo andando.', { sales: 380, pop: 800, orders: 5 })] },
  ] },
  { id: 'VII', name: 'Ato VII · Brasil: Centro-Oeste', desc: 'Safra, espaço e uma capital desenhada.', cities: [
    { id: 'b_goiania', name: 'Goiânia', map: 'random', seed: 4409, par: 820, kit: kit(58, 3), desc: '🌳 Verde, ampla e crescendo rápido.', brief: 'A cidade cresce depressa. Pinte as áreas cedo, antes que cada prédio nasça num canto.', stages: [
      st('Primeiros setores', 'Áreas largas rendem mais do que faixas finas.', { planned: 5, pop: 140 }, { road: 26, avenue: 4 }),
      st('Praças e rotatórias', 'Rotatória no cruzamento cheio, semáforo no médio.', { planned: 14, pop: 440, sales: 150 }, { road: 30, roundabout: 2, bus: 1 }),
      st('Capital verde', 'Capriche nos bairros mais distantes.', { planned: 24, pop: 820, sales: 340 })] },
    { id: 'b_cuiaba', name: 'Cuiabá', map: 'plain', par: 880, chain: 2, kit: kit(60, 0, 1), orders: true, desc: '🌾 Safra grande e pedidos maiores ainda.', brief: 'A safra chega toda de uma vez. Fazenda, fábrica, frota e loja: a corrente é tão forte quanto o elo mais fraco.', stages: [
      st('Plantio', 'Fazenda perto da fábrica, fábrica perto da loja.', { raw: 18, goods: 26 }, { road: 28, avenue: 4 }),
      st('Colheita', 'A transportadora alivia as fábricas cheias.', { raw: 65, fleet: 40, orders: 2, goods: 130 }, { road: 30, depot: 1 }),
      st('Supersafra', 'Tudo ao mesmo tempo, sem deixar parar.', { raw: 135, fleet: 110, orders: 5, goods: 290 })] },
    { id: 'b_cgrande', name: 'Campo Grande', map: 'lakes', seed: 3, par: 860, kit: kit(52, 3, 1), desc: '🐂 Longas distâncias e pouco asfalto.', brief: 'Tudo fica longe, e o asfalto é contado. Uma estrada bem posta serve a cinco prédios.', stages: [
      st('Estrada boiadeira', 'Pense num tronco único, com ramos curtos.', { sales: 35, fleet: 10 }, { road: 20, avenue: 4 }),
      st('Entre as lagoas', 'Contornar pode sair mais barato que a ponte.', { sales: 140, fleet: 60, pop: 330 }, { road: 24, depot: 1, motorway: 1 }),
      st('Portal do Pantanal', 'A via expressa encurta o mapa.', { sales: 310, fleet: 150, pop: 650 })] },
    { id: 'b_brasilia', name: 'Brasília', map: 'lake', par: 980, size: 'large', kit: kit(66, 4, 0, 1, 10), orders: true, desc: '✈️ A capital desenhada, em volta do lago.', brief: 'Tudo aqui nasceu de um desenho. Faça o seu: setores separados, avenidas largas e um lago no meio.', stages: [
      st('Plano piloto', 'Um setor para cada coisa.', { planned: 6, pop: 170, sales: 30, demand: 0.85 }, { road: 30, avenue: 5 }),
      st('Asas abertas', 'Ligue as duas margens do lago.', { planned: 16, pop: 480, sales: 170, orders: 2, demand: 0.85 }, { road: 32, depot: 1, motorway: 1, bridge: 2 }),
      st('Capital do país', 'O projeto inteiro funcionando.', { planned: 28, pop: 920, sales: 400, orders: 5, demand: 0.85 })] },
  ] },
  { id: 'VIII', name: 'Ato VIII · Brasil: Nordeste', desc: 'Praia, ilha, pontes e festa.', cities: [
    { id: 'b_salvador', name: 'Salvador', map: 'coast', seed: 17, par: 920, kit: kit(60, 3), orders: true, script: rep('liquidacao', 150, 170, 6, 40), desc: '🥁 É festa: as lojas lotam de repente.', brief: 'Quando a festa começa, todo mundo vai às compras. Deixe as prateleiras cheias antes.', stages: [
      st('Cidade alta', 'Prateleira cheia é a melhor defesa.', { sales: 50, pop: 130 }, { road: 28, avenue: 4 }),
      st('Bloco na rua', 'Mais fábricas ligadas às mesmas lojas.', { sales: 180, orders: 2, pop: 400 }, { road: 30, depot: 1, bus: 1 }),
      st('Carnaval', 'O pico dos picos.', { sales: 400, orders: 5, pop: 780 })] },
    { id: 'b_recife', name: 'Recife', map: 'bay', par: 920, kit: kit(56, 6), script: rep('ponte', 160, 170, 5), desc: '🌉 A cidade das pontes.', brief: 'Dois rios, três terras e muitas pontes. Uma vai fechar quando você menos quer.', stages: [
      st('Marco zero', 'Espalhe as pontes em vez de juntar.', { sales: 40, pop: 120 }, { road: 26, bridge: 3 }),
      st('Entre rios', 'Avenida na ponte dobra o que ela aguenta.', { sales: 160, pop: 390 }, { road: 30, bridge: 3, avenue: 5 }),
      st('Veneza brasileira', 'Cada bairro com duas saídas.', { sales: 360, pop: 760 })] },
    { id: 'b_saoluis', name: 'São Luís', map: 'island', par: 940, kit: kit(56, 8), chain: 2, desc: '🏝️ A ilha depende do que vem de fora.', brief: 'Fazenda de um lado, loja do outro. Sem ponte, não há prateleira cheia.', stages: [
      st('Chegada à ilha', 'Primeiro a matéria-prima, depois o resto.', { raw: 14, goods: 20 }, { road: 26, bridge: 3 }),
      st('Maré cheia', 'Separe a ponte dos caminhões da ponte dos carros.', { raw: 55, goods: 110, sales: 110 }, { road: 30, bridge: 3, depot: 1 }),
      st('Azulejos', 'A ilha inteira abastecida.', { raw: 120, goods: 250, sales: 250, pop: 520 })] },
    { id: 'b_fortaleza', name: 'Fortaleza', map: 'coast', seed: 23, par: 1020, size: 'large', kit: kit(66, 4, 1, 1), events: true, orders: true, desc: '☀️ Orla cheia e mapa grande.', brief: 'O movimento se espalha pela costa. Leve gente e carga por dentro, não só pela praia.', stages: [
      st('Beira-mar', 'Abra uma segunda rua longe da orla.', { sales: 50, fleet: 14, pop: 140 }, { road: 30, avenue: 5 }),
      st('Terra da luz', 'Leve a frota para perto das fábricas novas.', { sales: 190, fleet: 70, orders: 3, pop: 440 }, { road: 34, depot: 1, bus: 1, bridge: 1 }),
      st('Vento a favor', 'Só falta manter o ritmo.', { sales: 440, fleet: 170, orders: 6, pop: 880 })] },
  ] },
  { id: 'IX', name: 'Ato IX · Brasil: Norte e final', desc: 'Rios enormes e a maior cidade do país.', cities: [
    { id: 'b_palmas', name: 'Palmas', map: 'lakes', seed: 9, par: 940, kit: kit(60, 4, 0, 1), desc: '🌅 A capital mais nova, de lagoa em lagoa.', brief: 'Cidade nova, calor e água por todo lado. Planeje os setores em volta das lagoas.', stages: [
      st('Do zero', 'Defina as áreas antes de tudo.', { planned: 6, sales: 40 }, { road: 28, bridge: 1 }),
      st('Setores', 'Cada lagoa contornada é uma ponte guardada.', { planned: 16, sales: 170, pop: 420 }, { road: 30, avenue: 5, motorway: 1 }),
      st('Girassol', 'A cidade nova já é grande.', { planned: 27, sales: 380, pop: 840 })] },
    { id: 'b_belem', name: 'Belém', map: 'coast', seed: 31, par: 980, kit: kit(60, 4, 1), orders: true, script: rep('chuva', 110, 130, 8, 45), desc: '☔ Chove todo dia, na mesma hora.', brief: 'A chuva da tarde é certa. As ruas da margem alagam: a cidade precisa funcionar sem elas.', stages: [
      st('Antes da chuva', 'Rua de margem não pode ser a única saída.', { sales: 45, fleet: 12 }, { road: 28, avenue: 4 }),
      st('Ver-o-peso', 'O mercado compra muito e com prazo.', { sales: 180, orders: 3, pop: 420 }, { road: 32, depot: 1, bridge: 2 }),
      st('Porta da floresta', 'Faça chuva ou faça sol.', { sales: 400, orders: 6, pop: 800 })] },
    { id: 'b_manaus', name: 'Manaus', map: 'meet', size: 'large', par: 1100, kit: kit(66, 6, 1, 1), chain: 2, orders: true, desc: '🛶 O encontro das águas, com tudo no meio.', brief: 'Dois rios gigantes, fábricas, fazendas e frota. As pontes custam caro e valem ouro.', stages: [
      st('Encontro das águas', 'Comece por uma margem só.', { raw: 16, sales: 30 }, { road: 30, bridge: 3 }),
      st('Polo industrial', 'Fábrica sem matéria-prima não produz.', { raw: 70, fleet: 45, sales: 150, pop: 380 }, { road: 34, depot: 1, bridge: 2, avenue: 5 }),
      st('Coração da floresta', 'As três margens num ritmo só.', { raw: 150, fleet: 120, orders: 5, sales: 340, pop: 720 })] },
    { id: 'b_saopaulo', name: 'São Paulo', map: 'random', seed: 9111, size: 'large', par: 1500, kit: kit(75, 5, 1, 2, 10), chain: 2, events: true, orders: true, desc: '🏙️ O grande final: a cidade que não para.', brief: 'Tudo o que você aprendeu, na maior cidade do país. Quatro etapas, um só objetivo: não deixar engarrafar.', stages: [
      st('Terra da garoa', 'Monte a base com calma.', { sales: 45, raw: 14, pop: 140 }, { road: 32, avenue: 5, depot: 1 }),
      st('Marginais', 'Uma via rápida em cada lado do rio.', { sales: 180, planned: 8, fleet: 50, pop: 430 }, { road: 36, bridge: 2, motorway: 1, bus: 1 }),
      st('Centro expandido', 'Separe caminhão, carro e ônibus.', { sales: 400, orders: 5, fleet: 130, pop: 820 }, { road: 40, motorway: 1, depot: 1, avenue: 6 }),
      st('A cidade que não para', 'A última etapa da volta pelo Brasil.', { sales: 720, orders: 9, fleet: 220, raw: 260, pop: 1250 })] },
  ] },
];

const EMPTY_GOAL = { goods: 0, sales: 0, pop: 0, maxCongestion: 100, minBusShare: 0, collapse: true, demand: 0.75 };
/** @param {City} c @returns {Scenario} */
const toScenario = (c) => ({
  id: c.id, name: c.name, hidden: true, map: c.map, seed: c.seed, size: c.size || 'medium', par: c.par, desc: `${c.desc} ${c.stages.length} etapas.`, brief: c.brief,
  goal: { ...EMPTY_GOAL, ...c.stages[c.stages.length - 1].goal }, inventory: c.kit, stages: c.stages.map((s) => ({ ...s, goal: { demand: 0.75, ...s.goal } })),
  startLike: 'career', grow: true, weekly: true, orders: Boolean(c.orders), events: Boolean(c.events), script: c.script, chain: c.chain,
  factories: [], supermarkets: [], malls: [], homes: [], paths: [],
});
export const BRASIL_SCENARIOS = REGIONS.flatMap((r) => r.cities.map(toScenario));
export const BRASIL_ACTS = REGIONS.map((r) => ({ id: r.id, name: r.name, desc: r.desc, phases: r.cities.map((c) => ({ id: c.id })) }));
export const isBrasil = (/** @type {string} */ id) => id.startsWith('b_');
