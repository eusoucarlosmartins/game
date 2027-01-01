// native.js — recursos do aparelho. No site ficam desligados; o aplicativo os liga em app/main.js.
export const native = {
  /** O aplicativo vende a versão completa: liga o cadeado e os anúncios. No site, `?loja` imita o aplicativo para testar. */ store: typeof location !== 'undefined' && /[?&]loja\b/.test(location.search),
  /** Mostra um anúncio; chama `opened` quando ele aparece e responde se foi visto até o fim. Vazio: anúncio de teste. @type {((kind: 'prize' | 'break', opened: () => void) => Promise<boolean>) | null} */ showAd: null,
  /** Pergunta à loja, ao abrir, se este jogador já comprou (celular novo ou reinstalado). @type {(() => Promise<boolean>) | null} */ owned: null,
  /** Compra a versão completa. Vazio: compra de teste. @type {(() => Promise<boolean>) | null} */ buy: null,
  /** Vibração curta. @type {((kind: 'win' | 'warn') => void) | null} */ buzz: null,
  /** Entrega um arquivo pela janela de envio do aparelho. @type {((name: string, text: string) => Promise<void>) | null} */ shareFile: null,
};
