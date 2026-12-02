// Telas do arquivo .ilha: exportar para a família (dois toques), receber e atualizar o perfil, cópia de segurança e
// "Esqueci o PIN". O seletor não filtra por extensão (o iPad deixaria o .ilha cinza): o tipo é conferido pelos bytes.
// "Preparar" e "Compartilhar" são dois toques porque a cifra demora e o navigator.share só vale logo depois de um toque.
import { el, botao } from '../nucleo/ui.js';
import { campo } from './campos.js';
import { gerarSenha, normalizarSenha } from '../nucleo/palavras.js';
import { pareceArquivoIlha, TETO_ARQUIVO } from '../nucleo/cifra.js';
import { exportarPerfil, exportarTudo, restaurarTudo, conferirArquivoParaPin } from '../nucleo/pacote.js';

const FRASES = {
  'senha-errada': 'As 4 palavras não abrem este arquivo. Confira e tente de novo.',
  'arquivo-invalido': 'Este arquivo está com defeito ou incompleto. Peça outro.',
  'formato-novo': 'Este arquivo é de uma versão mais nova da Ilha. Atualize a Ilha e tente de novo.',
  'arquivo-grande': 'Este arquivo passa de 60 MB. Peça um arquivo menor.',
  'sem-cripto': 'Este navegador não tem a proteção que o arquivo precisa. Atualize o aparelho.',
  'nao-e-ilha': 'Este arquivo não é da Ilha. Escolha o arquivo terminado em .ilha.',
  'arquivo-de-outro-perfil': 'Este arquivo é de um perfil que não está neste aparelho.',
  'arquivo-da-familia': 'Este é o arquivo que vai para a família. Para trocar o PIN da profissional, use a cópia de segurança.',
  'sem-arquivo': 'Escolha o arquivo primeiro.',
  'sem-senha': 'Digite as 4 palavras.',
  'perfil-nao-publicado': 'Publique o perfil antes de exportar.',
  'perfil-inexistente': 'Este perfil não está mais neste aparelho.',
};
export const fraseDoErro = e => FRASES[e && e.message] || 'Não deu para usar o arquivo. Tente de novo.';

// Compartilhar quando o aparelho aceita arquivo no compartilhamento; senão, baixar.
export async function entregarArquivo(arquivo) {
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: arquivo.name }); return 'compartilhado'; } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelado';
    }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo.name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'baixado';
}

const FRASE_ENTREGA = {
  compartilhado: 'Arquivo enviado.',
  baixado: 'Arquivo salvo em Downloads (no iPad, em Arquivos).',
  cancelado: '',
};

function moldura(titulo, dataTeste, voltar, ...conteudo) {
  return el('div', { class: 'adulto', 'data-teste': dataTeste },
    el('div', { class: 'adulto-topo' }, el('div', {}, el('strong', {}, titulo), el('span', {}, 'Área do adulto')),
      botao('Voltar', voltar, { dataTeste: dataTeste + '-voltar' })),
    el('div', { class: 'painel-adulto' }, ...conteudo));
}

function campoSenha(dataTeste, aoMudar) {
  const c = campo({ rotulo: 'As 4 palavras da senha', tipo: 'texto', valor: '', maximo: 80, dataTeste, aoMudar });
  const entrada = c.querySelector('input');
  entrada.setAttribute('autocapitalize', 'none');
  entrada.setAttribute('autocorrect', 'off');
  entrada.spellcheck = false;
  return c;
}

async function lerArquivos(lista) {
  const saida = [];
  for (const f of lista) {
    if (f.size > TETO_ARQUIVO) throw new Error('arquivo-grande');
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (!pareceArquivoIlha(bytes)) throw new Error('nao-e-ilha');
    saida.push(bytes);
  }
  return saida;
}

// Escolher o arquivo (ou vários) e digitar as 4 palavras. aoAbrir(listaDeBytes, senha) faz o trabalho; erro vira frase.
export function formularioDeArquivo({ prefixo, multiplo = false, rotulo = 'Abrir', aoAbrir }) {
  let leitura = Promise.resolve([]);
  let senha = '';
  let ocupado = false;
  const erro = el('p', { class: 'erro', 'data-teste': prefixo + '-erro', role: 'alert' });
  const mostrar = texto => { erro.textContent = texto || ''; };
  const entrada = el('input', { type: 'file', multiple: multiplo, 'data-teste': prefixo + '-arquivo', onchange: e => {
    mostrar('');
    leitura = lerArquivos([...(e.target.files || [])]);
    leitura.catch(x => mostrar(fraseDoErro(x)));
  } });
  const abrir = botao(rotulo, async () => {
    if (ocupado) return;
    let lista;
    try { lista = await leitura; } catch (x) { mostrar(fraseDoErro(x)); return; }
    if (!lista.length) { mostrar(FRASES['sem-arquivo']); return; }
    const s = normalizarSenha(senha);
    if (!s) { mostrar(FRASES['sem-senha']); return; }
    ocupado = true;
    abrir.disabled = true;
    mostrar('Abrindo o arquivo...');
    try { await aoAbrir(lista, s); mostrar(''); } catch (x) { mostrar(fraseDoErro(x)); } finally { ocupado = false; abrir.disabled = false; }
  }, { classe: 'botao-p cheio', dataTeste: prefixo + '-abrir' });
  return el('div', { class: 'form-arquivo' },
    el('label', { class: 'campo-arquivo' }, el('span', {}, multiplo ? 'Arquivos .ilha' : 'Arquivo .ilha'), entrada),
    campoSenha(prefixo + '-senha', v => { senha = v; }), erro, el('div', { class: 'linha-botoes' }, abrir));
}

// Profissional: o perfil publicado vai num arquivo com uma senha nova de 4 palavras.
export function exportarParaFamilia({ telas, loja, perfil, voltar }) {
  let arquivo = null;
  let senha = '';
  const erro = el('p', { class: 'erro', 'data-teste': 'exportar-erro', role: 'alert' });
  const situacao = el('p', { 'data-teste': 'exportar-situacao', 'aria-live': 'polite' });
  const preparar = async e => {
    const b = e.currentTarget;
    b.disabled = true;
    erro.textContent = '';
    situacao.textContent = 'Preparando o arquivo...';
    try {
      senha = gerarSenha();
      arquivo = await exportarPerfil(loja, perfil.id, senha);
      desenhar();
    } catch (x) { erro.textContent = fraseDoErro(x); situacao.textContent = ''; b.disabled = false; }
  };
  const compartilhar = async () => {
    erro.textContent = '';
    try { situacao.textContent = FRASE_ENTREGA[await entregarArquivo(arquivo)]; } catch (x) { erro.textContent = 'Não deu para entregar o arquivo. Tente de novo.'; }
  };
  const desenhar = () => telas.abrirCamadaAdulto(moldura('Exportar para a família', 'exportar', voltar,
    el('section', { class: 'bloco' }, el('h2', {}, perfil.apelido),
      !arquivo ? [
        el('p', {}, 'O arquivo leva a versão publicada deste perfil e as fotos que ela usa, protegido por uma senha de 4 palavras.'),
        situacao, erro,
        el('div', { class: 'linha-botoes' }, botao('Preparar arquivo', preparar, { classe: 'botao-p cheio', dataTeste: 'exportar-preparar' })),
      ] : [
        el('p', {}, 'Senha deste arquivo:'),
        el('p', { class: 'senha-arquivo', 'data-teste': 'exportar-senha' }, senha.split('-').join(' ')),
        el('p', {}, 'Anote as 4 palavras e passe à família por outro caminho: falando, por telefone ou numa mensagem separada do arquivo. A senha não fica guardada neste aparelho.'),
        situacao, erro,
        el('div', { class: 'linha-botoes' }, botao('Compartilhar', compartilhar, { classe: 'botao-p cheio', dataTeste: 'exportar-compartilhar' })),
      ])));
  desenhar();
}

// Profissional: cópia de segurança de todos os perfis (um arquivo por perfil) e restauração.
export function copiaDeSeguranca({ telas, loja, voltar, aoRestaurar }) {
  let arquivos = null;
  let senha = '';
  const erro = el('p', { class: 'erro', 'data-teste': 'copia-erro', role: 'alert' });
  const situacao = el('p', { 'data-teste': 'copia-situacao', 'aria-live': 'polite' });
  const preparar = async e => {
    const b = e.currentTarget;
    b.disabled = true;
    erro.textContent = '';
    situacao.textContent = 'Preparando a cópia...';
    try {
      senha = gerarSenha();
      arquivos = await exportarTudo(loja, senha);
      situacao.textContent = '';
      desenhar();
    } catch (x) { erro.textContent = fraseDoErro(x); situacao.textContent = ''; b.disabled = false; }
  };
  const guardar = arquivo => async () => {
    erro.textContent = '';
    try { situacao.textContent = FRASE_ENTREGA[await entregarArquivo(arquivo)]; } catch (x) { erro.textContent = 'Não deu para guardar o arquivo. Tente de novo.'; }
  };
  const restaurar = formularioDeArquivo({ prefixo: 'restaurar', multiplo: true, rotulo: 'Restaurar', aoAbrir: async (lista, s) => {
    const r = await restaurarTudo(loja, lista, s);
    await aoRestaurar(r);
  } });
  const desenhar = () => telas.abrirCamadaAdulto(moldura('Cópia de segurança', 'copia', voltar,
    el('section', { class: 'bloco' }, el('h2', {}, 'Fazer a cópia'),
      !arquivos ? [
        el('p', {}, 'Um arquivo por perfil, com o rascunho, a versão publicada, as versões anteriores e as fotos. Guarde os arquivos fora deste aparelho.'),
        situacao, erro,
        botao('Preparar a cópia', preparar, { classe: 'botao-p cheio', dataTeste: 'copia-preparar' }),
      ] : arquivos.length ? [
        el('p', {}, 'Senha da cópia:'),
        el('p', { class: 'senha-arquivo', 'data-teste': 'copia-senha' }, senha.split('-').join(' ')),
        el('p', {}, 'Anote as 4 palavras num lugar seguro, longe dos arquivos. Sem elas, a cópia não abre.'),
        situacao, erro,
        el('div', { class: 'linha-botoes', 'data-teste': 'copia-arquivos' }, arquivos.map((a, i) => botao('Guardar ' + a.name, guardar(a), { dataTeste: 'copia-guardar-' + i }))),
      ] : el('p', { class: 'vazio' }, 'Nenhum perfil neste aparelho.')),
    el('section', { class: 'bloco', 'data-teste': 'restaurar' }, el('h2', {}, 'Restaurar uma cópia'),
      el('p', {}, 'Escolha os arquivos da cópia e digite as 4 palavras. Os perfis da cópia substituem os de mesmo nome deste aparelho; os outros ficam.'),
      restaurar)));
  desenhar();
}

// "Esqueci o PIN": o arquivo do perfil com a senha prova quem é; depois, o PIN novo. Resolve com true ou false.
export function esqueciPin({ telas, loja, papel, criarPinNovo }) {
  return new Promise(resolver => {
    const explicacao = papel === 'profissional'
      ? 'Escolha um arquivo da sua cópia de segurança e digite as 4 palavras dela. Depois, crie o PIN novo.'
      : 'Escolha o arquivo do perfil que a profissional mandou e digite as 4 palavras dele. Depois, crie o PIN novo. O que a criança tem neste aparelho continua.';
    const form = formularioDeArquivo({ prefixo: 'esqueci', rotulo: 'Conferir', aoAbrir: async (lista, s) => {
      const prova = await conferirArquivoParaPin(loja, lista[0], s, { papel });
      const ok = await criarPinNovo(prova.trocar);
      resolver(ok);
    } });
    telas.abrirCamadaAdulto(moldura('Esqueci o PIN', 'esqueci', () => resolver(false),
      el('section', { class: 'bloco' }, el('p', {}, explicacao), form)));
  });
}
