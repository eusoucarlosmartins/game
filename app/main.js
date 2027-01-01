// main.js — o que só existe no aplicativo: letras embutidas, botão voltar, vibração
// e envio de arquivos. O jogo em si é o mesmo do site.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import { App } from '@capacitor/app';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { native } from '../src/native.js';

native.buzz = (kind) => { Haptics.notification({ type: kind === 'win' ? NotificationType.Success : NotificationType.Warning }).catch(() => {}); };
native.shareFile = async (name, text) => {
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [uri] }).catch(() => {}); // fechar a janela de envio não é erro
};
native.store = true;
const { goBack } = await import('../src/main.js');
App.addListener('backButton', () => { if (!goBack()) App.minimizeApp(); });
