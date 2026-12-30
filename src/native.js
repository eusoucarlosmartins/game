// native.js — recursos do aparelho. No site ficam desligados; o aplicativo os liga em app/main.js.
export const native = {
  /** Vibração curta. @type {((kind: 'win' | 'warn') => void) | null} */ buzz: null,
  /** Entrega um arquivo pela janela de envio do aparelho. @type {((name: string, text: string) => Promise<void>) | null} */ shareFile: null,
};
