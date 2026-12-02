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
import { ferramenta } from '../ferramentas/indice.js';

const arteDoPersonagem = p => 'arte:' + (p === 'lume' ? 'lume-feliz' : p);

export function criarArea({ telas, loja, voltasPin, primeiraTela, abrirEditor, servico, soLeitura = false, opcoes = {} }) {
  const pinOpcoes = voltasPin ? { iter: voltasPin } : {};
  const editor = opcoes.abrirEditor || abrirEditor || (id => abrirEditorPadrao({ telas, loja, perfilId: id, servico, voltar: () => mostrarArea('profissional') }));

  async function abrir(motivo) {
    if (soLeitura) { mostrarSoLeitura(); return; }
    // a janela que não tem a trava de escrita não grava nada, nem a contagem de PIN errado: sem área do adulto nela
    if (loja.sobreposta) { telas.avisar('Feche a outra janela da Ilha para entrar na área do adulto.', 'segunda-janela-adulto'); return; }
    const semPin = !(await temPin(loja, 'profissional')) && !(await temPin(loja, 'responsavel'));
    if (semPin) { if (telas.app.modo === 'familia') await receberPerfil(); else await primeiraAbertura(); return; }
    // a área inteira (perfis, trocar PIN, apagar tudo) sempre pede o PIN, mesmo vindo da faixa
    if (motivo === 'faixa') { const r = await pedirPin(telas, loja); if (r) await mostrarArea(r.papel); return; }
    if (!telas.app.modo) { const r = await pedirPin(telas, loja); if (r) await primeiraAbertura(); return; }
    const r = await pedirPin(telas, loja);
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
    const publicados = (await Promise.all(perfis.map(p => lerPerfil(loja, p.id)))).filter(r => r && r.publicado).map(r => r.publicado);
    const orientacoes = publicados.flatMap(p => (p.ferramentas.ligadas || [])
      .map(id => ({ id, texto: String(p.cfg[id] && p.cfg[id].orientacao || '').trim() }))
      .filter(o => o.texto)
      .map(o => el('div', { class: 'orientacao' }, el('h3', {}, p.apelido + ', ' + ferramenta(o.id).nome), el('p', {}, o.texto))));
    telas.abrirCamadaAdulto(moldura(papel === 'profissional' ? 'Perfis' : 'Família',
      el('section', { class: 'bloco' }, el('h2', {}, 'Usar com a criança'), lista),
      orientacoes.length ? el('section', { class: 'bloco', 'data-teste': 'area-orientacao' }, el('h2', {}, 'Orientação da profissional'), ...orientacoes) : null,
      el('section', { class: 'bloco' },
        perfis.length > 1 ? botao('Quem vai usar?', () => { telas.fecharCamadaAdulto(); telas.irPara('quem'); }, { dataTeste: 'area-quem' }) : null,
        botao('Aparelho', () => abrirAparelho({ telas, loja, servico, papel, voltasPin, voltar: () => mostrarArea(papel) }), { dataTeste: 'abrir-aparelho' })),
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

  async function receberPerfil() {
    const aviso = el('p', { 'data-teste': 'aviso-em-breve', hidden: true }, 'Em breve: nesta versão de teste o perfil ainda não chega por arquivo.');
    telas.abrirCamadaAdulto(moldura('Receber um perfil', el('section', { class: 'bloco' },
      el('p', {}, 'Salve o arquivo recebido em Arquivos no iPad ou em Downloads no Android.'),
      el('p', {}, 'Toque em Abrir arquivo, digite as 4 palavras e crie o PIN.'),
      botao('Abrir arquivo', () => { aviso.hidden = false; }, { classe: 'botao-p cheio', dataTeste: 'abrir-arquivo' }), aviso)));
  }

  return { abrir, mostrarArea, primeiraAbertura };
}
