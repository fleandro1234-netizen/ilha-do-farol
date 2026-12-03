// Telas do arquivo .ilha: exportar para a família (dois toques), receber e atualizar o perfil, cópia de segurança e
// "Esqueci o PIN". O seletor não filtra por extensão (o iPad deixaria o .ilha cinza): o tipo é conferido pelos bytes.
// "Preparar" e "Compartilhar" são dois toques porque a cifra demora e o navigator.share só vale logo depois de um toque.
import { el, botao, limpar } from '../nucleo/ui.js';
import { campo } from './campos.js';
import { gerarSenha, normalizarSenha } from '../nucleo/palavras.js';
import { pareceArquivoIlha, TETO_ARQUIVO } from '../nucleo/cifra.js';
import { exportarPerfil, exportarTudo, restaurarTudo, conferirArquivoParaPin } from '../nucleo/pacote.js';

const FRASES = {
  'senha-errada': 'Essas palavras não abrem este arquivo. Confira e tente de novo.',
  'arquivo-invalido': 'Este arquivo está com defeito ou incompleto. Peça outro.',
  'formato-novo': 'Este arquivo é de uma versão mais nova da Ilha. Atualize a Ilha e tente de novo.',
  'arquivo-grande': 'Este arquivo passa de 60 MB. Peça um arquivo menor.',
  'sem-cripto': 'Este navegador não tem a proteção que o arquivo precisa. Atualize o aparelho.',
  'nao-e-ilha': 'Este arquivo não é da Ilha. Escolha o arquivo terminado em .ilha.',
  'arquivo-de-outro-perfil': 'Este arquivo é de um perfil que não está neste aparelho.',
  'arquivo-da-familia': 'Este é o arquivo que vai para a família. Para trocar o PIN da profissional, use a cópia de segurança.',
  'sem-arquivo': 'Escolha o arquivo primeiro.',
  'sem-senha': 'Digite as palavras da senha.',
  'perfil-nao-publicado': 'Publique o perfil antes de exportar.',
  'perfil-inexistente': 'Este perfil não está mais neste aparelho.',
  'copia-de-outro-aparelho': 'Esta cópia não foi feita neste aparelho nem restaurada nele. Use um arquivo da cópia de segurança deste aparelho.',
  'arquivo-antigo': 'Nada mudou: o perfil deste aparelho continua na versão mais nova.',
  'arquivo-de-copia': 'Este arquivo é a cópia de segurança da profissional. Peça a ela o arquivo do perfil.',
  'copia-repetida': 'Há dois arquivos do mesmo perfil. Escolha um arquivo de cada perfil.',
  'restauracao-pela-metade': 'Parte da cópia entrou e parte não. Confira os perfis e restaure de novo os que faltaram.',
  'perfil-grande': 'Com as fotos e as gravações, este perfil passa de 60 MB. Tire as fotos e as gravações que ele não usa e tente de novo.',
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

// Pergunta dentro da tela (sem o confirm do navegador): mostra as linhas e espera o sim ou o não.
export function perguntar(lugar, linhas, { sim, nao = 'Cancelar', prefixo }) {
  return new Promise(resolver => {
    const fechar = r => { limpar(lugar); resolver(r); };
    limpar(lugar).append(el('div', { class: 'confirmar', 'data-teste': prefixo + '-pergunta' },
      linhas.map(t => el('p', {}, t)),
      el('div', { class: 'linha-botoes' },
        botao(sim, () => fechar(true), { classe: 'botao-p cheio', dataTeste: prefixo + '-sim' }),
        botao(nao, () => fechar(false), { dataTeste: prefixo + '-nao' }))));
  });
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
  const c = campo({ rotulo: 'As palavras da senha', tipo: 'texto', valor: '', maximo: 80, dataTeste, aoMudar });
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

// Escolher o arquivo (ou vários) e digitar as palavras da senha. aoAbrir(listaDeBytes, senha) faz o trabalho; erro vira frase.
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

// Profissional: o perfil publicado vai num arquivo com uma senha nova de 5 palavras.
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
        el('p', {}, 'O arquivo leva a versão publicada deste perfil e as fotos que ela usa, protegido por uma senha de 5 palavras.'),
        situacao, erro,
        el('div', { class: 'linha-botoes' }, botao('Preparar arquivo', preparar, { classe: 'botao-p cheio', dataTeste: 'exportar-preparar' })),
      ] : [
        el('p', {}, 'Senha deste arquivo:'),
        el('p', { class: 'senha-arquivo', 'data-teste': 'exportar-senha' }, senha.split('-').join(' ')),
        el('p', {}, 'Anote as 5 palavras e passe à família por outro caminho: falando, por telefone ou numa mensagem separada do arquivo. A senha não fica guardada neste aparelho.'),
        situacao, erro,
        el('div', { class: 'linha-botoes' }, botao('Compartilhar', compartilhar, { classe: 'botao-p cheio', dataTeste: 'exportar-compartilhar' })),
      ])));
  desenhar();
}

// Profissional: cópia de segurança de todos os perfis (um arquivo por perfil) e restauração.
export function copiaDeSeguranca({ telas, loja, voltar, aoRestaurar }) {
  let arquivos = null;
  let fora = [];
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
      fora = [];
      arquivos = await exportarTudo(loja, senha, { aoFicarFora: apelido => fora.push(apelido) });
      situacao.textContent = '';
      desenhar();
    } catch (x) { erro.textContent = fraseDoErro(x); situacao.textContent = ''; b.disabled = false; }
  };
  const guardar = arquivo => async () => {
    erro.textContent = '';
    try { situacao.textContent = FRASE_ENTREGA[await entregarArquivo(arquivo)]; } catch (x) { erro.textContent = 'Não deu para guardar o arquivo. Tente de novo.'; }
  };
  const pergunta = el('div', { 'data-teste': 'restaurar-lugar' });
  const feito = el('p', { 'data-teste': 'restaurar-feito', 'aria-live': 'polite' });
  const linhaDe = x => (x.versaoAparelho === null
    ? `${x.apelido}: chega a este aparelho (versão ${x.versaoCopia}).`
    : `${x.apelido}: a versão ${x.versaoAparelho} deste aparelho é trocada pela versão ${x.versaoCopia} da cópia${x.versaoCopia < x.versaoAparelho ? ', que é mais antiga' : ''}.`);
  const restaurar = formularioDeArquivo({ prefixo: 'restaurar', multiplo: true, rotulo: 'Restaurar', aoAbrir: async (lista, s) => {
    feito.textContent = '';
    let r;
    try {
      r = await restaurarTudo(loja, lista, s, { confirmar: resumo => perguntar(pergunta, ['Antes de gravar, confira o que muda:',
        ...resumo.map(linhaDe), 'O rascunho, a versão publicada e as versões anteriores desses perfis ficam iguais aos da cópia. Isso não se desfaz.'],
      { sim: 'Restaurar', prefixo: 'restaurar-ok' }) });
    } catch (x) {
      // o que entrou antes da falha já vale: a criança não fica olhando um perfil trocado pela metade
      if (x && Array.isArray(x.restaurados) && x.restaurados.some(y => y.perfilId === telas.app.perfilId)) telas.irPara('neutra');
      throw x;
    }
    if (!r.length) { feito.textContent = 'Nada foi restaurado.'; return; }
    await aoRestaurar(r);
  } });
  const avisoFora = () => (fora.length ? el('p', { class: 'erro', 'data-teste': 'copia-fora' },
    'Ficou fora da cópia por passar de 60 MB com as fotos e as gravações: ' + fora.join(', ') + '. Tire as fotos e as gravações que o perfil não usa e faça a cópia de novo.') : null);
  const desenhar = () => telas.abrirCamadaAdulto(moldura('Cópia de segurança', 'copia', voltar,
    el('section', { class: 'bloco' }, el('h2', {}, 'Fazer a cópia'),
      !arquivos ? [
        el('p', {}, 'Um arquivo por perfil, com o rascunho, a versão publicada, as versões anteriores e as fotos. Cada arquivo leva também os modelos guardados neste aparelho. Guarde os arquivos fora deste aparelho.'),
        situacao, erro,
        botao('Preparar a cópia', preparar, { classe: 'botao-p cheio', dataTeste: 'copia-preparar' }),
      ] : arquivos.length ? [
        el('p', {}, 'Senha da cópia:'),
        el('p', { class: 'senha-arquivo', 'data-teste': 'copia-senha' }, senha.split('-').join(' ')),
        el('p', {}, 'Anote as 5 palavras num lugar seguro, longe dos arquivos. Sem elas, a cópia não abre.'),
        situacao, erro,
        el('div', { class: 'linha-botoes', 'data-teste': 'copia-arquivos' }, arquivos.map((a, i) => botao('Guardar ' + a.name, guardar(a), { dataTeste: 'copia-guardar-' + i }))),
        avisoFora(),
      ] : fora.length ? avisoFora() : el('p', { class: 'vazio' }, 'Nenhum perfil neste aparelho.')),
    el('section', { class: 'bloco', 'data-teste': 'restaurar' }, el('h2', {}, 'Restaurar uma cópia'),
      el('p', {}, 'Escolha os arquivos da cópia e digite as palavras da senha dela. Antes de gravar, a Ilha mostra o que muda. Cada perfil da cópia troca o mesmo perfil deste aparelho; os outros perfis ficam. Os modelos guardados na cópia entram junto com os deste aparelho.'),
      restaurar, pergunta, feito)));
  desenhar();
}

// "Esqueci o PIN": o arquivo do perfil com a senha prova quem é; depois, o PIN novo. Resolve com true ou false.
export function esqueciPin({ telas, loja, papel, criarPinNovo }) {
  return new Promise(resolver => {
    const explicacao = papel === 'profissional'
      ? 'Escolha um arquivo da cópia de segurança feita neste aparelho (ou restaurada nele) e digite as palavras da senha dela. Depois, crie o PIN novo.'
      : 'Escolha o arquivo do perfil que a profissional mandou e digite as palavras da senha dele. Depois, crie o PIN novo. O que a criança tem neste aparelho continua.';
    const form = formularioDeArquivo({ prefixo: 'esqueci', rotulo: 'Conferir', aoAbrir: async (lista, s) => {
      const prova = await conferirArquivoParaPin(loja, lista[0], s, { papel });
      const ok = await criarPinNovo(prova.trocar);
      resolver(ok);
    } });
    telas.abrirCamadaAdulto(moldura('Esqueci o PIN', 'esqueci', () => resolver(false),
      el('section', { class: 'bloco' }, el('p', {}, explicacao), form)));
  });
}
