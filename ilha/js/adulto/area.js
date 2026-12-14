// Área do adulto: o que acontece depois do gesto "segurar Adulto 1,6 s".
// Na tela da criança, o PIN abre a faixa de controles. Na tela neutra (ou pelo botão "Área do adulto" da faixa),
// abre a área: perfis da profissional, ou o menu da família. Na primeira abertura, pergunta o modo do aparelho.
import { el, botao, limpar, figura } from '../nucleo/ui.js';
import { pedirPin, criarPinTela } from './pin-tela.js';
import { listarPerfis, lerPerfil, criarPerfil, duplicarPerfil, apagarPerfil } from '../nucleo/perfis.js';
import { PERSONAGENS, NOMES_DOS_PERSONAGENS } from '../nucleo/esquema.js';
import { limparMidiasSemUso } from '../nucleo/midia.js';
import { temPin } from '../nucleo/pin.js';
import { campo, escolhaComFiguras } from './campos.js';
import { abrirEditor as abrirEditorPadrao } from './editor.js';
import { abrirAparelho } from './aparelho.js';
import { formularioDeArquivo, exportarParaFamilia, perguntar } from './arquivo-tela.js';
import { importarPacote } from '../nucleo/pacote.js';
import { ferramenta } from '../ferramentas/indice.js';
import { pode } from '../nucleo/acesso.js';
import { abrirVozDaFamilia } from './voz-familia-tela.js';

const arteDoPersonagem = p => 'arte:' + (p === 'lume' ? 'lume-feliz' : p);

export function criarArea({ telas, loja, voltasPin, primeiraTela, abrirEditor, servico, soLeitura = false, opcoes = {} }) {
  const pinOpcoes = voltasPin ? { iter: voltasPin } : {};
  const editor = opcoes.abrirEditor || abrirEditor || (id => abrirEditorPadrao({ telas, loja, perfilId: id, servico, voltar: () => mostrarArea('profissional') }));

  async function abrir(motivo) {
    if (soLeitura) { mostrarSoLeitura(); return; }
    // a janela que não tem a trava de escrita não grava nada, nem a contagem de PIN errado: sem área do adulto nela
    if (loja.sobreposta) { telas.avisar('Feche a outra janela da Ilha para entrar na área do adulto.', 'segunda-janela-adulto'); return; }
    const semPin = !(await temPin(loja, 'profissional')) && !(await temPin(loja, 'responsavel'));
    if (semPin) {
      if (telas.app.modo !== 'familia') { await primeiraAbertura(); return; }
      // o perfil já chegou e o PIN ficou para depois: só falta o PIN
      const recebido = (await listarPerfis(loja)).find(p => p.publicado);
      if (recebido) mostrarFaltaPin(recebido.id); else await receberPerfil();
      return;
    }
    // a área inteira (perfis, trocar PIN, apagar tudo) sempre pede o PIN, mesmo vindo da faixa
    if (motivo === 'faixa') { const r = await pedirPin(telas, loja, pinOpcoes); if (r) await mostrarArea(r.papel); return; }
    if (!telas.app.modo) { const r = await pedirPin(telas, loja, pinOpcoes); if (r) await primeiraAbertura(); return; }
    const r = await pedirPin(telas, loja, pinOpcoes);
    if (!r) return;
    const naCrianca = telas.app.perfilId && !['neutra', 'quem'].includes(telas.app.rota);
    if (naCrianca) { telas.faixa.abrir(r.papel, telas.app.perfil.janelaAdultoMin); telas.desenharFaixa(); return; }
    await mostrarArea(r.papel);
  }

  function moldura(titulo, ...conteudo) {
    return el('div', { class: 'adulto', 'data-teste': 'area-adulto' },
      el('div', { class: 'adulto-topo' }, el('div', {}, el('strong', {}, titulo), el('span', {}, 'Área do adulto')),
        botao('Fechar', () => telas.fecharCamadaAdulto(), { dataTeste: 'area-fechar' })),
      el('div', { class: 'painel-adulto' }, ...conteudo));
  }

  // Dados de uma versão mais nova da Ilha: sem PIN, sem perfis, sem editar; o único caminho é atualizar o app.
  function mostrarSoLeitura() {
    const procurar = async () => {
      if (!servico) return;
      await servico.procurarVersao();
      if (servico.estado && servico.estado.novaVersao) servico.trocarAgora();
    };
    telas.abrirCamadaAdulto(moldura('Atualize a Ilha', el('section', { class: 'bloco', 'data-teste': 'area-so-leitura' },
      el('p', {}, 'Os dados deste aparelho são de uma versão mais nova da Ilha.'),
      el('p', {}, 'Até a Ilha ser atualizada, nada pode ser mudado neste aparelho, para esses dados não se perderem. O Comunicar continua funcionando.'),
      botao('Procurar versão nova', procurar, { classe: 'botao-p cheio', dataTeste: 'so-leitura-procurar' }))));
  }

  async function mostrarArea(papel) {
    if (papel === 'profissional') { await mostrarPerfisProfissional(); return; }
    const perfis = (await listarPerfis(loja)).filter(p => p.publicado);
    const usar = id => { telas.fecharCamadaAdulto(); telas.trocarPerfil(id); };
    const lista = el('div', { class: 'lista-perfis', 'data-teste': 'area-perfis' },
      perfis.length ? perfis.map(p => el('button', { type: 'button', class: 'perfil-linha', 'data-teste': 'usar-' + p.id, onclick: () => usar(p.id) },
        figura(arteDoPersonagem(p.personagem), NOMES_DOS_PERSONAGENS[p.personagem]), el('span', {}, p.apelido)))
        : el('p', { class: 'vazio' }, 'Nenhum perfil publicado neste aparelho.'));
    // orientação que a profissional escreveu para quem cuida (decisão dele, 01/12): o responsável lê aqui, atrás do
    // PIN, nunca na tela da criança. Alvo e critério continuam só da profissional.
    const registros = (await Promise.all(perfis.map(p => lerPerfil(loja, p.id)))).filter(r => r && r.publicado);
    const publicados = registros.map(r => r.publicado);
    // a co-regulação do Como Estou (como o adulto ajuda a criança a se acalmar) também é só do adulto: aparece aqui
    const CAMPOS_DO_ADULTO = [['orientacao', ''], ['coregulacao', ': como ajudar a se acalmar']];
    const orientacoes = publicados.flatMap(p => (p.ferramentas.ligadas || [])
      .flatMap(id => CAMPOS_DO_ADULTO.map(([campo, sufixo]) => ({ id, campo, sufixo, texto: String(p.cfg[id] && p.cfg[id][campo] || '').trim() })))
      .filter(o => o.texto)
      .map(o => el('div', { class: 'orientacao', 'data-teste': 'orientacao-' + o.id + '-' + o.campo },
        el('h3', {}, p.apelido + ', ' + ferramenta(o.id).nome + o.sufixo), el('p', {}, o.texto))));
    // Etapa 6, G1: a voz da família, só nos perfis em que a profissional liberou gravar ou ajustar
    const comVoz = registros.filter(r => pode(papel, 'gravarVoz', r.publicado) || pode(papel, 'ajustarVoz', r.publicado))
      .map(r => ({ id: r.id, apelido: r.publicado.apelido }));
    telas.abrirCamadaAdulto(moldura(papel === 'profissional' ? 'Perfis' : 'Família',
      el('section', { class: 'bloco' }, el('h2', {}, 'Usar com a criança'), lista),
      orientacoes.length ? el('section', { class: 'bloco', 'data-teste': 'area-orientacao' }, el('h2', {}, 'Orientação da profissional'), ...orientacoes) : null,
      comVoz.length ? el('section', { class: 'bloco', 'data-teste': 'area-voz' }, el('h2', {}, 'Voz'),
        el('div', { class: 'linha-botoes' }, comVoz.map(p => botao('Voz de ' + p.apelido,
          () => abrirVozDaFamilia({ telas, loja, perfilId: p.id, voltar: () => mostrarArea(papel) }), { dataTeste: 'familia-voz-abrir-' + p.id })))) : null,
      el('section', { class: 'bloco' },
        perfis.length > 1 ? botao('Quem vai usar?', () => { telas.fecharCamadaAdulto(); telas.irPara('quem'); }, { dataTeste: 'area-quem' }) : null,
        botao('Aparelho', () => abrirAparelho({ telas, loja, servico, papel, voltasPin, voltar: () => mostrarArea(papel) }), { dataTeste: 'abrir-aparelho' })),
      el('section', { class: 'bloco' }, el('h2', {}, 'Arquivo novo da profissional'),
        el('p', {}, 'Quando a profissional mandar um arquivo novo, abra aqui. O saldo, a rotina e o tempo de hoje continuam.'),
        botao('Abrir arquivo novo', () => atualizarPorArquivo(papel), { dataTeste: 'atualizar-perfil' })),
      el('section', { class: 'bloco' }, botao('Ir para a tela neutra', () => { telas.fecharCamadaAdulto(); telas.irPara('neutra'); }, { dataTeste: 'area-neutra' }))));
  }

  async function mostrarPerfisProfissional() {
    const perfis = await listarPerfis(loja);
    const usar = id => { telas.fecharCamadaAdulto(); telas.trocarPerfil(id); };
    const linhas = perfis.length ? perfis.map(p => el('div', { class: 'perfil-linha', 'data-teste': 'perfil-' + p.id },
      figura(arteDoPersonagem(p.personagem), NOMES_DOS_PERSONAGENS[p.personagem]),
      el('div', { class: 'perfil-dados' }, el('strong', {}, p.apelido), el('span', {}, p.publicado ? 'Publicado, versão ' + p.ultimaVersao : 'Ainda não publicado')),
      el('div', { class: 'linha-botoes' },
        p.publicado ? botao('Usar com a criança', () => usar(p.id), { dataTeste: 'usar-' + p.id }) : null,
        editor ? botao('Editar', () => editor(p.id), { dataTeste: 'editar-' + p.id }) : null,
        p.publicado ? botao('Exportar para a família', () => exportarParaFamilia({ telas, loja, perfil: p, voltar: mostrarPerfisProfissional }), { dataTeste: 'exportar-' + p.id }) : null,
        botao('Duplicar', () => formularioDuplicar(p), { dataTeste: 'duplicar-' + p.id }),
        botao('Apagar', () => formularioApagar(p), { dataTeste: 'apagar-' + p.id, classe: 'botao-p perigo' }))
    )) : el('p', { class: 'vazio' }, 'Nenhum perfil neste aparelho.');
    telas.abrirCamadaAdulto(moldura('Perfis',
      el('section', { class: 'bloco' }, el('div', { class: 'linha-botoes' }, botao('Novo perfil', formularioNovo, { classe: 'botao-p cheio', dataTeste: 'novo-perfil' }), botao('Aparelho', () => abrirAparelho({ telas, loja, servico, papel: 'profissional', voltasPin, voltar: () => mostrarArea('profissional') }), { dataTeste: 'abrir-aparelho' })),
        el('div', { class: 'lista-perfis', 'data-teste': 'area-perfis' }, linhas)),
      el('section', { class: 'bloco' }, botao('Ir para a tela neutra', () => { telas.fecharCamadaAdulto(); telas.irPara('neutra'); }, { dataTeste: 'area-neutra' }))));
  }

  function formularioNovo() {
    let apelido = '';
    let personagem = 'lume';
    let partida = 'comunicacao';
    const erro = el('p', { class: 'erro', 'data-teste': 'novo-erro', hidden: true });
    const desenhar = () => telas.abrirCamadaAdulto(moldura('Novo perfil',
      el('section', { class: 'bloco', 'data-teste': 'form-novo' },
        campo({ rotulo: 'Apelido', tipo: 'texto', valor: apelido, maximo: 24, dataTeste: 'novo-apelido', aoMudar: v => { apelido = v; } }),
        escolhaComFiguras({ opcoes: PERSONAGENS.map(id => ({ valor: id, rotulo: NOMES_DOS_PERSONAGENS[id], figura: arteDoPersonagem(id) })), valor: personagem, nome: 'novo-personagem', dataTeste: 'novo-personagem', aoMudar: v => { personagem = v; desenhar(); } }),
        campo({ rotulo: 'Ponto de partida', tipo: 'opcao', valor: partida, dataTeste: 'novo-partida', opcoes: [['comunicacao', 'Comunicação'], ['rotinaFichas', 'Rotina e fichas'], ['tudo', 'Tudo'], ['vazio', 'Vazio']], aoMudar: v => { partida = v; } }),
        erro, el('div', { class: 'linha-botoes' },
          botao('Criar', async () => { if (!apelido.trim()) { erro.hidden = false; erro.textContent = 'Escreva um apelido.'; return; } let id; try { id = await criarPerfil(loja, { apelido: apelido.trim(), personagem, partida }); } catch (e) { erro.hidden = false; erro.textContent = 'Não deu para criar o perfil neste aparelho. Tente de novo.'; return; } editor(id); }, { classe: 'botao-p cheio', dataTeste: 'novo-criar' }),
          botao('Cancelar', mostrarPerfisProfissional, { dataTeste: 'novo-cancelar' })) )));
    desenhar();
  }

  function formularioDuplicar(perfil) {
    let apelido = '';
    const erroDup = el('p', { class: 'erro', 'data-teste': 'duplicar-erro', hidden: true });
    telas.abrirCamadaAdulto(moldura('Duplicar perfil', el('section', { class: 'bloco' }, el('p', {}, 'A cópia não leva as fotos deste perfil.'),
      campo({ rotulo: 'Apelido da cópia', tipo: 'texto', valor: apelido, maximo: 24, dataTeste: 'duplicar-apelido', aoMudar: v => { apelido = v; } }), erroDup,
      el('div', { class: 'linha-botoes' }, botao('Duplicar', async () => { if (!apelido.trim()) { erroDup.hidden = false; erroDup.textContent = 'Escreva um apelido.'; return; } await duplicarPerfil(loja, perfil.id, apelido.trim()); await mostrarPerfisProfissional(); }, { classe: 'botao-p cheio', dataTeste: 'duplicar-confirmar' }), botao('Cancelar', mostrarPerfisProfissional)))));
  }

  function formularioApagar(perfil) {
    let confirmacao = '';
    const erro = el('p', { class: 'erro', 'data-teste': 'apagar-erro', hidden: true });
    telas.abrirCamadaAdulto(moldura('Apagar perfil', el('section', { class: 'bloco', 'data-teste': 'form-apagar' }, el('div', { class: 'confirmar' },
      el('p', {}, 'Para apagar ' + perfil.apelido + ' e tudo dele neste aparelho, digite o apelido:'),
      el('p', { class: 'ajuda', 'data-teste': 'apagar-modelos-ficam' }, 'Os modelos que você guardou a partir deste perfil continuam na lista de modelos. Apague lá os que não quiser mais.'),
      campo({ rotulo: 'Apelido', tipo: 'texto', valor: confirmacao, maximo: 24, dataTeste: 'apagar-apelido', aoMudar: v => { confirmacao = v; } }), erro,
      el('div', { class: 'linha-botoes' }, botao('Apagar para sempre', async () => { if (confirmacao !== perfil.apelido) { erro.hidden = false; erro.textContent = 'O texto não bate com o apelido.'; return; } if (telas.app.perfilId === perfil.id) telas.irPara('neutra'); /* o perfil em uso sai da tela antes: nada dele volta a ser gravado */ await apagarPerfil(loja, perfil.id); await limparMidiasSemUso(loja); await mostrarPerfisProfissional(); }, { classe: 'botao-p perigo', dataTeste: 'apagar-confirmar' }), botao('Cancelar', mostrarPerfisProfissional))))));
  }

  async function primeiraAbertura() {
    const escolher = modo => async () => {
      const papel = modo === 'profissional' ? 'profissional' : 'responsavel';
      if (modo === 'profissional') {
        const ok = await criarPinTela(telas, loja, papel, pinOpcoes);
        if (!ok) return;
      }
      await loja.gravar('aparelho', 'modo', modo);
      telas.definirModo(modo);
      if (modo === 'profissional') await mostrarArea('profissional'); else await receberPerfil();
    };
    telas.abrirCamadaAdulto(moldura('Primeira abertura',
      el('section', { class: 'bloco' },
        el('h2', {}, 'De quem é este aparelho?'),
        el('p', {}, 'A escolha fica gravada neste aparelho.'),
        el('div', { class: 'linha-botoes' },
          botao('Da profissional', escolher('profissional'), { classe: 'botao-p cheio', dataTeste: 'modo-profissional' }),
          botao('Da família', escolher('familia'), { classe: 'botao-p cheio', dataTeste: 'modo-familia' })))));
  }

  // Família sem PIN: o primeiro perfil chega pelo arquivo; depois, o PIN do responsável.
  async function receberPerfil() {
    const form = formularioDeArquivo({ prefixo: 'receber', aoAbrir: async (lista, senha) => {
      const r = await importarPacote(loja, lista[0], senha, { soPerfil: true });
      await depoisDeReceber(r.perfilId);
    } });
    telas.abrirCamadaAdulto(moldura('Receber um perfil', el('section', { class: 'bloco', 'data-teste': 'receber' },
      el('p', {}, 'Salve o arquivo recebido em Arquivos no iPad ou em Downloads no Android.'),
      el('p', {}, 'Escolha o arquivo, digite as palavras da senha que a profissional passou e crie o PIN.'), form)));
  }

  async function depoisDeReceber(perfilId) {
    if (!(await temPin(loja, 'responsavel'))) {
      const ok = await criarPinTela(telas, loja, 'responsavel', pinOpcoes);
      if (!ok) { mostrarFaltaPin(perfilId); return; }
    }
    telas.fecharCamadaAdulto();
    await telas.trocarPerfil(perfilId);
  }

  function mostrarFaltaPin(perfilId) {
    telas.abrirCamadaAdulto(moldura('Falta o PIN', el('section', { class: 'bloco', 'data-teste': 'falta-pin' },
      el('p', {}, 'O perfil chegou. Falta criar o PIN do responsável: ele protege a área do adulto.'),
      botao('Criar o PIN', () => depoisDeReceber(perfilId), { classe: 'botao-p cheio', dataTeste: 'falta-pin-criar' }))));
  }

  // Família com PIN: arquivo novo do mesmo perfil (atualiza) ou de um irmão (perfil novo neste aparelho).
  function atualizarPorArquivo(papel) {
    const feito = el('p', { 'data-teste': 'atualizar-feito', 'aria-live': 'polite' });
    const pergunta = el('div', { 'data-teste': 'atualizar-lugar' });
    // um arquivo velho aberto de novo (do WhatsApp, por exemplo) não volta o perfil sem o sim do adulto
    const confirmarAntigo = q => perguntar(pergunta, [
      'Este arquivo tem a versão ' + q.versaoArquivo + ' do perfil. Este aparelho já tem a versão ' + q.versaoAparelho + ', mais nova.',
      'Se usar o arquivo mais antigo, o que mudou depois dele sai deste aparelho.'],
    { sim: 'Usar o mais antigo', nao: 'Manter a versão ' + q.versaoAparelho, prefixo: 'atualizar-antigo' });
    const form = formularioDeArquivo({ prefixo: 'atualizar', aoAbrir: async (lista, senha) => {
      feito.textContent = '';
      const r = await importarPacote(loja, lista[0], senha, { soPerfil: true, confirmarAntigo });
      const apelido = ((await lerPerfil(loja, r.perfilId)).publicado || {}).apelido || '';
      // o perfil em uso na tela da criança passa a mostrar a versão nova
      if (telas.app.perfilId === r.perfilId) await telas.trocarPerfil(r.perfilId);
      feito.textContent = r.voltou ? apelido + ' voltou para a versão ' + r.versao + '.'
        : r.atualizado ? apelido + ' atualizado para a versão ' + r.versao + '.' : apelido + ' chegou neste aparelho.';
    } });
    telas.abrirCamadaAdulto(moldura('Arquivo novo', el('section', { class: 'bloco', 'data-teste': 'atualizar' },
      el('p', {}, 'Escolha o arquivo novo e digite as palavras da senha dele.'), form, pergunta, feito,
      botao('Voltar', () => mostrarArea(papel), { dataTeste: 'atualizar-voltar' }))));
  }

  return { abrir, mostrarArea, primeiraAbertura };
}
