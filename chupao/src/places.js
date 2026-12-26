// places.js — os lugares para cavar. Cada um muda o terreno, a água, o clima, o preço e os achados.

/** @param {string[]} pairs 'emoji nome' */
const finds = (...pairs) => pairs.map((p) => { const i = p.indexOf(' '); return { emoji: p.slice(0, i), name: p.slice(i + 1) }; });

/**
 * level: nível normal da água (m); depth: fundo; tall/lift: altura e volume das dunas; tide: sobe e desce da maré (m);
 * raw/value: preço da areia suja e multiplicador da lavada; weather: o que o cartão de tempo faz.
 * @typedef {{ id: string, name: string, emoji: string, desc: string, start: string, end: string, licence: string, level: number, depth: number, tall: number, lift: number, tide: number, raw: number, value: number,
 *   weather: 'chuva' | 'cheia' | 'vento', finds: { emoji: string, name: string }[] }} Place
 */
/** @type {Place[]} */
export const PLACES = [
  {
    id: 'areal', name: 'Areal', emoji: '🏜️', desc: 'Uma duna de areia e água embaixo. O melhor para começar.', start: 'Um areal é seu. Você tem as mãos e um carrinho. Tire tudo!',
    end: 'O areal acabou e virou um lago com árvores e capivaras.', licence: 'libera cavar abaixo do nível da água e usar chupão',
    level: 0, depth: 14, tall: 15, lift: 1, tide: 0, raw: 45, value: 1, weather: 'chuva',
    finds: finds('🐚 Concha gigante', '🍾 Garrafa antiga', '🪙 Moeda de réis', '🦴 Osso de preguiça-gigante', '⚓ Âncora enferrujada', '🏺 Pote de barro', '⚽ Bola de 1970', '🚗 Fusca enterrado', '📻 Rádio de pilha', '💍 Aliança perdida', '🗿 Pedra com cara', '🧰 Baú do pirata'),
  },
  {
    id: 'rio', name: 'Beira do rio', emoji: '🏞️', desc: 'Quase tudo embaixo d\'água: é o reino do chupão. A cheia traz areia nova.', start: 'Um banco de areia na beira do rio. A água está logo ali embaixo: corra atrás da licença!',
    end: 'O banco de areia acabou e virou uma baía cheia de peixes.', licence: 'libera cavar abaixo do nível da água e usar chupão',
    level: 0.6, depth: 17, tall: 8, lift: 0.6, tide: 0, raw: 50, value: 1.05, weather: 'cheia',
    finds: finds('🛶 Canoa indígena', '🎣 Vara de pescar', '🐟 Peixe de pedra', '🥾 Bota do pescador', '🔔 Sino da balsa', '🏺 Moringa de barro', '🪨 Pepita de ouro', '🚲 Bicicleta afundada', '🐊 Dente de jacaré', '🔑 Chave misteriosa', '🪆 Boneca antiga', '📦 Caixa do correio'),
  },
  {
    id: 'praia', name: 'Canal da praia', emoji: '🏖️', desc: 'A maré sobe e desce. Areia salgada vale pouco suja e muito lavada.', start: 'O canal da praia entupiu de areia e os barcos não passam. Desentupa tudo!',
    end: 'O canal está limpo e os barcos voltaram a passar.', licence: 'libera dragar abaixo do nível do mar e usar chupão',
    level: 0, depth: 14, tall: 10, lift: 0.8, tide: 0.7, raw: 28, value: 1.18, weather: 'chuva',
    finds: finds('⚓ Âncora de navio', '🦀 Caranguejo de pedra', '🐚 Búzio gigante', '🩴 Chinelo perdido', '🕶️ Óculos de sol', '🏐 Bola de vôlei', '🧜 Estátua de sereia', '🦈 Dente de tubarão', '🍾 Carta na garrafa', '🔱 Tridente', '🏄 Prancha antiga', '💰 Tesouro naufragado'),
  },
  {
    id: 'deserto', name: 'Deserto', emoji: '🐪', desc: 'Dunas gigantes e nenhuma água: entram as máquinas de terra. O vento empurra a areia.', start: 'Dunas até perder de vista e nenhuma gota de água. Aqui chupão não serve!',
    end: 'As dunas acabaram, a água brotou do fundo e nasceu um oásis.', licence: 'libera cavar abaixo do nível do terreno e usar as máquinas grandes',
    level: -30, depth: 8, tall: 24, lift: 1.7, tide: 0, raw: 42, value: 0.95, weather: 'vento',
    finds: finds('🦖 Dente de dinossauro', '🏺 Vaso do faraó', '🐪 Sela de camelo', '🪔 Lâmpada mágica', '🧞 Anel do gênio', '☄️ Pedaço de meteoro', '🧭 Bússola do explorador', '🦂 Escorpião de âmbar', '👑 Coroa perdida', '🛩️ Hélice de avião', '📜 Mapa do tesouro', '🗝️ Chave da pirâmide'),
  },
];
/** @param {any} id */
export const placeOf = (id) => PLACES.find((p) => p.id === id) || PLACES[0];
