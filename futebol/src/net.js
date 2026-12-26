// net.js — sala online por código (WebRTC via PeerJS). Quem cria a sala é o
// "anfitrião": roda a partida e manda o estado; quem entra manda só o joystick.
// O servidor público do PeerJS só apresenta os dois aparelhos; depois a conversa
// é direta entre eles.
import { Peer } from 'peerjs';

const PREFIX = 'monstrinhosfc-v2-';

/** Código de 4 dígitos (fácil de digitar), sem começar com 0. */
export const newCode = () => String(1000 + Math.floor(Math.random() * 9000));

/** @param {string} code @param {string} [prefix] cada jogo usa o seu, para as salas não se misturarem */
export const peerId = (code, prefix = PREFIX) => prefix + code.replace(/\D/g, '');

/**
 * @typedef {{ send: (msg: any) => void, close: () => void }} Link
 * @typedef {{ onMessage: (msg: any) => void, onClose: (why: string) => void }} Handlers
 */

/** @param {any} conn @param {Handlers} h @returns {Link} */
export const HEARTBEAT_TIMEOUT = 6000;

function wrapConn(conn, h) {
  let open = true;
  let lastSeen = Date.now();
  /** @param {string} why */
  const fail = (why) => { if (open) { open = false; clearInterval(beat); h.onClose(why); } };
  conn.on('data', (/** @type {any} */ d) => {
    lastSeen = Date.now();
    if (d && d.t === 'ping') return;
    h.onMessage(d);
  });
  conn.on('close', () => fail('O outro jogador saiu da sala.'));
  conn.on('error', () => fail('A conexão caiu.'));
  // batimento: celular que fecha a aba ou perde o sinal nem sempre avisa;
  // sem notícias por 6 s, considera que caiu.
  const beat = setInterval(() => {
    if (conn.open) conn.send({ t: 'ping' });
    if (Date.now() - lastSeen > HEARTBEAT_TIMEOUT) { try { conn.close(); } catch { /* */ } fail('A conexão com o outro jogador caiu.'); }
  }, 1000);
  return {
    send: (msg) => { if (open && conn.open) conn.send(msg); },
    close: () => { open = false; clearInterval(beat); try { conn.close(); } catch { /* já fechada */ } },
  };
}

/**
 * Cria a sala. Chama `onGuest` quando alguém entra com a senha certa.
 * @param {{ senha: string, prefix?: string, onGuest: (link: Link, hello: any) => Handlers, onError: (why: string) => void }} o
 * @returns {Promise<{ code: string, close: () => void }>}
 */
export function hostRoom(o) {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const attempt = () => {
      const code = newCode();
      const peer = new Peer(peerId(code, o.prefix), { debug: 0 });
      let guest = false;
      peer.on('open', () => resolve({ code, close: () => peer.destroy() }));
      peer.on('error', (/** @type {any} */ err) => {
        if (err.type === 'unavailable-id' && tries++ < 5) { peer.destroy(); attempt(); return; }
        if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
          o.onError('Sem conexão com a internet (ou ela está bloqueando o jogo online).');
          reject(err);
        }
      });
      peer.on('connection', (/** @type {any} */ conn) => {
        conn.on('open', () => {
          // primeira mensagem do convidado: apresentação com a senha
          const first = (/** @type {any} */ d) => {
            conn.off('data', first);
            if (!d || d.t !== 'hello') { conn.close(); return; }
            if (guest) { conn.send({ t: 'reject', why: 'A sala já está cheia.' }); setTimeout(() => conn.close(), 300); return; }
            if ((o.senha || '') !== (d.senha || '')) { conn.send({ t: 'reject', why: 'Senha errada.' }); setTimeout(() => conn.close(), 300); return; }
            guest = true;
            /** @type {Handlers} */
            const box = { onMessage: () => {}, onClose: () => {} };
            const link = wrapConn(conn, { onMessage: (m) => box.onMessage(m), onClose: (w) => { guest = false; box.onClose(w); } });
            Object.assign(box, o.onGuest(link, d));
          };
          conn.on('data', first);
        });
      });
    };
    attempt();
  });
}

/**
 * Entra na sala pelo código.
 * @param {string} code @param {any} hello apresentação ({ name, creature, senha })
 * @param {Handlers} h @param {string} [prefix]
 * @returns {Promise<Link>}
 */
export function joinRoom(code, hello, h, prefix) {
  return new Promise((resolve, reject) => {
    const peer = new Peer({ debug: 0 });
    let settled = false;
    const fail = (/** @type {string} */ why) => {
      if (settled) return;
      settled = true;
      peer.destroy();
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail('Não achei essa sala. Confira o código.'), 12000);
    peer.on('error', (/** @type {any} */ err) => {
      clearTimeout(timer);
      fail(err.type === 'peer-unavailable' ? 'Não achei essa sala. Confira o código.' : 'Sem conexão com a internet.');
    });
    peer.on('open', () => {
      const conn = peer.connect(peerId(code, prefix), { reliable: true, serialization: 'json' });
      conn.on('open', () => {
        conn.send({ t: 'hello', ...hello });
        const first = (/** @type {any} */ d) => {
          if (!d) return;
          if (d.t === 'reject') { clearTimeout(timer); fail(d.why || 'Não deu para entrar.'); return; }
          if (d.t !== 'welcome') return;
          conn.off('data', first);
          clearTimeout(timer);
          settled = true;
          const link = wrapConn(conn, h);
          const close = link.close;
          link.close = () => { close(); peer.destroy(); };
          h.onMessage(d);
          resolve(link);
        };
        conn.on('data', first);
      });
    });
  });
}
