// Editor do perfil (rascunho): abas, pré-visualização como criança e como responsável, publicar e versões.
import { el, figura, botao, limpar } from '../nucleo/ui.js';
import { campo, escolhaComFiguras, campoFigura } from './campos.js';
import { motorDoPerfil } from '../nucleo/toque.js';

// Etapa 6, E4: os tempos do toque andam de 50 em 50 ms, de 0 a 2 s (os mesmos da Minha Voz de antes)
const motorEmFaixa = v => (Number.isFinite(Number(v)) ? Math.min(2000, Math.max(0, Math.round(Number(v) / 50) * 50)) : 0);
import { botaoGuardarModelo } from './modelos-tela.js';
import { editorDeCartoes, FIGURAS_DA_ILHA } from './editor-cartoes.js';
import { lerPerfil, editarRascunho, validarParaPublicar, publicar, listarVersoes, restaurarVersao, partesMudadas } from '../nucleo/perfis.js';
import { idsRegistrados, ferramenta } from '../ferramentas/indice.js';
import { vozesDisponiveis, somDeToque } from '../nucleo/voz.js';
import { reconciliarTudo } from '../nucleo/estado.js';
import { limparMidiasSemUso } from '../nucleo/midia.js';
import { reconciliarVozDaFamilia } from '../nucleo/voz-familia.js';
import { sobrepor } from '../nucleo/loja.js';
import { carregarSimbolos } from '../nucleo/simbolos.js';
import { pedirPin } from './pin-tela.js';
import { guardarModelo } from '../nucleo/modelos.js';
import { escolherModelo } from './modelos-tela.js';
import { escolherFigura as abrirBiblioteca } from './biblioteca.js';
import { blocoImprimir } from './imprimir-tela.js';
import { criarCampoVoz } from './campo-voz.js';

const nomesPartes = { perfil: 'Apelido e personagem', ferramentas: 'Ferramentas', comunicar: 'Comunicar', aparencia: 'Aparência e sentidos', voz: 'Voz', familia: 'Família' };
const mensagens = {
  'sem-ferramenta': 'Ligue pelo menos uma ferramenta.',
  'comunicar-sem-recusa': 'O Comunicar precisa de um cartão de recusa no primeiro nível (por exemplo, Não quero).',
  'comunicar-sem-pausa-ou-ajuda': 'O Comunicar precisa de um cartão de pausa ou de ajuda no primeiro nível.',
  'comunicar-sem-necessidade': 'O Comunicar precisa de um cartão de necessidade no primeiro nível (água, banheiro, dor ou comer).',
  'comunicar-ferramenta-desligada': 'O Comunicar abre uma ferramenta que está desligada.',
};
const nomeParte = id => nomesPartes[id] || (ferramenta(id) && ferramenta(id).nome) || id;

export async function abrirEditor({ telas, loja, perfilId, aba = 'ferramentas', voltar, servico }) {
  const indice = await carregarSimbolos();
  const escolherFigura = atual => abrirBiblioteca({ telas, loja, perfilId, indice, figuras: FIGURAS_DA_ILHA, atual });
  const campoVoz = criarCampoVoz({ loja, perfilId });
  // modelos do aparelho: guardar o que já existe neste perfil e pôr uma cópia em outro
  const modelos = { guardar: (tipo, valor) => guardarModelo(loja, tipo, valor), escolher: tipo => escolherModelo({ telas, loja, tipo }) };
  let atual = aba;
  const raiz = el('div', { class: 'adulto', 'data-teste': 'editor' });
  const corpo = el('div', { class: 'painel-adulto' });
  const mudar = fn => editarRascunho(loja, perfilId, fn);
  const abrirPrevia = async papel => {
    await loja.descarregar();
    const reg = await lerPerfil(loja, perfilId);
    const rascunho = reg.rascunho;
    telas.fecharCamadaAdulto();
    // a prévia é a tela da criança: voltar ao editor pede o PIN da profissional (cancelar continua na prévia)
    await telas.trocarPerfil(perfilId, { previa: { papel, loja: sobrepor(loja), perfil: rascunho, aoSair: async () => {
      const r = await pedirPin(telas, loja, { titulo: 'Voltar ao editor' });
      if (!r || r.papel !== 'profissional' || !telas.app.previa) return;
      telas.faixa.fechar(); telas.irPara('neutra'); abrirEditor({ telas, loja, perfilId, aba: atual, voltar, servico });
    } } });
    if (papel === 'responsavel') { telas.faixa.abrir('responsavel', 30); telas.desenharFaixa(); }
  };
  const desenhar = async () => {
    const reg = await lerPerfil(loja, perfilId);
    if (!reg) { voltar(); return; }
    const r = reg.rascunho;
    const ligadas = r.ferramentas.ordem.filter(id => r.ferramentas.ligadas.includes(id));
    const abas = [['ferramentas', 'Ferramentas'], ['comunicar', 'Comunicar'], ['aparencia', 'Aparência e sentidos'], ...ligadas.map(id => [id, ferramenta(id).nome]), ['familia', 'Família'], ['versoes', 'Versões']];
    if (!abas.some(([id]) => id === atual)) atual = 'ferramentas';
    limpar(raiz).append(
      el('div', { class: 'adulto-topo' }, el('div', {}, el('strong', {}, r.apelido), el('span', {}, 'Editar perfil')),
        el('div', { class: 'linha-botoes' }, botao('Pré-visualizar como criança', () => abrirPrevia('crianca'), { dataTeste: 'previa-crianca' }), botao('Pré-visualizar como responsável', () => abrirPrevia('responsavel'), { dataTeste: 'previa-responsavel' }), botao('Publicar', abrirPublicar, { dataTeste: 'publicar', classe: 'botao-p cheio' }), botao('Voltar aos perfis', voltar, { dataTeste: 'editor-voltar' }))),
      el('nav', { class: 'abas', 'aria-label': 'Ajustes do perfil' }, abas.map(([id, nome]) => el('button', { type: 'button', class: ['aba', id === atual && 'ativa'], 'data-teste': 'aba-' + id, onclick: () => { atual = id; desenhar(); } }, nome))), corpo);
    limpar(corpo).append(await conteudo(r));
    telas.abrirCamadaAdulto(raiz);
  };
  const conteudo = async r => {
    const ligadas = r.ferramentas.ordem.filter(id => r.ferramentas.ligadas.includes(id));
    if (atual === 'ferramentas') return el('section', { class: 'bloco' }, r.ferramentas.ordem.map(id => {
      const f = ferramenta(id), ligada = r.ferramentas.ligadas.includes(id);
      return el('div', { class: 'ferramenta-editor' }, figura(f.arte, f.nome), el('strong', {}, f.nome),
        campo({ rotulo: 'Ligada', tipo: 'interruptor', valor: ligada, dataTeste: 'ligar-' + id, aoMudar: async v => { await mudar(x => { x.ferramentas.ligadas = x.ferramentas.ligadas.filter(k => k !== id); if (v) x.ferramentas.ligadas.push(id); }); desenhar(); } }),
        el('div', { class: 'linha-botoes' }, botao('Subir', async () => { await mudar(x => { const i = x.ferramentas.ordem.indexOf(id); if (i) [x.ferramentas.ordem[i - 1], x.ferramentas.ordem[i]] = [x.ferramentas.ordem[i], x.ferramentas.ordem[i - 1]]; }); desenhar(); }, { dataTeste: 'subir-' + id }), botao('Descer', async () => { await mudar(x => { const i = x.ferramentas.ordem.indexOf(id); if (i < x.ferramentas.ordem.length - 1) [x.ferramentas.ordem[i], x.ferramentas.ordem[i + 1]] = [x.ferramentas.ordem[i + 1], x.ferramentas.ordem[i]]; }); desenhar(); }, { dataTeste: 'descer-' + id })));
    }), campo({ rotulo: 'Abrir direto em', tipo: 'opcao', valor: r.ferramentas.abrirEm || '', dataTeste: 'abrir-em', opcoes: [['', 'Painel'], ...ligadas.map(id => [id, ferramenta(id).nome])], aoMudar: v => mudar(x => { x.ferramentas.abrirEm = v || null; }) }));
    if (atual === 'comunicar') return el('section', { class: 'bloco' },
      campo({ rotulo: 'Comunicar ligado', tipo: 'interruptor', valor: r.comunicar.ligado, dataTeste: 'comunicar-ligado', ajuda: 'A profissional desliga só para a criança que não usa comunicação pelo app.', aoMudar: v => mudar(x => { x.comunicar.ligado = v; }) }),
      campo({ rotulo: 'Lado', tipo: 'opcao', valor: r.comunicar.lado, dataTeste: 'comunicar-lado', opcoes: [['direita', 'Direita'], ['esquerda', 'Esquerda']], aoMudar: v => mudar(x => { x.comunicar.lado = v; }) }),
      campo({ rotulo: 'O que abre', tipo: 'opcao', valor: r.comunicar.abre, dataTeste: 'comunicar-abre', opcoes: [['rapido', 'Painel rápido'], ['preciso', 'Eu Preciso'], ['voz', 'Minha Voz']], aoMudar: v => mudar(x => { x.comunicar.abre = v; }) }),
      el('p', { class: 'ajuda' }, 'O primeiro nível precisa de um cartão de recusa, um de pausa ou ajuda e um de necessidade.'),
      editorDeCartoes({ cartoes: r.comunicar.cartoesRapidos, minimo: 1, maximo: 8, dataTeste: 'rapido', escolherFigura, modelos, campoVoz,
        aoMudar: lista => { r.comunicar.cartoesRapidos = lista; mudar(x => { x.comunicar.cartoesRapidos = lista; }); } }),
      blocoImprimir({ titulo: 'Comunicar', cartoes: () => r.comunicar.cartoesRapidos, dataTeste: 'imprimir-comunicar', loja, perfilId }));
    if (atual === 'aparencia') return aparencia(r);
    if (atual === 'familia') return el('section', { class: 'bloco' }, Object.entries({ darFicha: 'Dar e desfazer ficha', retirarFicha: 'Retirar ficha (só vale se o Meu Tesouro permitir retirar)', confirmarTroca: 'Confirmar a troca', organizarRotina: 'Organizar a rotina do dia', timer: 'Começar, pausar, parar e estender o timer', editarOpcoes: 'Ligar e desligar opções de escolha e confirmar a escolha (escolha não é compromisso)', gravarVoz: 'Gravar a voz de um cartão', ajustarVoz: 'Ajustar volume e velocidade da voz' }).map(([k, rotulo]) => campo({ rotulo, tipo: 'interruptor', valor: r.familia[k], dataTeste: 'familia-' + k, aoMudar: v => mudar(x => { x.familia[k] = v; }) })));
    if (atual === 'versoes') return versoes();
    const f = ferramenta(atual);
    if (!f || !f.editor) return el('section', { class: 'bloco' }, el('p', {}, 'Esta ferramenta ainda não tem ajustes nesta versão.'));
    const aba = atual; // a fila pode rodar depois de trocar de aba: grava sempre nesta ferramenta
    const no = f.editor({ id: aba, perfilId, cfg: structuredClone(r.cfg[aba]), mudar: fn => mudar(x => { fn(x.cfg[aba]); }), ui: { el, figura, botao, limpar }, campos: { campo, escolhaComFiguras, campoFigura, campoVoz }, editorDeCartoes: o => editorDeCartoes({ modelos, campoVoz, ...o }), figurasDaIlha: FIGURAS_DA_ILHA, escolherFigura, modelos, botaoGuardarModelo, blocoImprimir: o => blocoImprimir({ loja, perfilId, ...o }), catalogoDoTesouro: () => (r.ferramentas.ligadas.includes('tesouro') ? (r.cfg.tesouro.catalogo || []).filter(i => i.texto.trim()).map(i => ({ id: i.id, texto: i.texto })) : []) });
    return el('section', { class: 'bloco' }, no);
  };
  const aparencia = r => {
    const op = (rotulo, chave, valor, opcoes, dataTeste) => campo({ rotulo, tipo: 'opcao', valor, opcoes, dataTeste, aoMudar: v => mudar(x => { x.aparencia[chave] = v; }) });
    const vozes = vozesDisponiveis();
    return el('section', { class: 'bloco' },
      op('Texto', 'texto', r.aparencia.texto, [['P', 'P'], ['M', 'M'], ['G', 'G']], 'ap-texto'), op('Botões', 'botoes', r.aparencia.botoes, [['P', 'P'], ['M', 'M'], ['G', 'G']], 'ap-botoes'), op('Espaçamento', 'espaco', r.aparencia.espaco, [['P', 'P'], ['M', 'M'], ['G', 'G']], 'ap-espaco'), op('Contraste', 'contraste', r.aparencia.contraste, [['padrao', 'Padrão'], ['alto', 'Alto']], 'ap-contraste'), op('Fundo', 'fundo', r.aparencia.fundo, [['liso', 'Liso'], ['ilha', 'Ilha']], 'ap-fundo'), op('Menos movimento', 'menosMovimento', r.aparencia.menosMovimento, [['aparelho', 'Seguir o aparelho'], ['sim', 'Sim'], ['nao', 'Não']], 'ap-movimento'),
      campo({ rotulo: 'Som de toque', tipo: 'interruptor', valor: r.aparencia.somToque, dataTeste: 'ap-som', ajuda: 'Um som curto e suave quando a criança toca num botão. Não soa quando o toque já fala. Usa o volume da voz.', aoMudar: v => { mudar(x => { x.aparencia.somToque = v; }); if (v) somDeToque({ volume: r.voz.volume }); } }), campo({ rotulo: 'Cartão grande', tipo: 'faixa', valor: r.aparencia.cartaoGrandeMs, min: 0, max: 5000, passo: 500, sufixo: ' ms', ajuda: '0 desliga', dataTeste: 'ap-cartao-grande', aoMudar: v => mudar(x => { x.aparencia.cartaoGrandeMs = v; }) }), el('h3', { 'data-teste': 'ap-motor' }, 'Toque'), el('p', { class: 'ajuda' }, 'Valem no Eu Preciso, na Minha Voz, no Como Estou, no Minhas Escolhas e nos botões de avançar do Passo a Passo e das Histórias. No Comunicar vale só o toque repetido: lá o toque é sempre na hora.'), campo({ rotulo: 'Segurar para valer', tipo: 'faixa', valor: motorDoPerfil(r).segurarMs, min: 0, max: 2000, passo: 50, sufixo: ' ms', ajuda: 'O toque só vale depois de segurar este tempo. 0 desliga.', dataTeste: 'ap-segurar', aoMudar: v => mudar(x => { x.aparencia.motor = { ...motorDoPerfil(x), segurarMs: motorEmFaixa(v) }; }) }), campo({ rotulo: 'Ignorar toque repetido', tipo: 'faixa', valor: motorDoPerfil(r).ignorarRepetidoMs, min: 0, max: 2000, passo: 50, sufixo: ' ms', ajuda: 'Depois de um toque que valeu, outro toque dentro deste tempo não conta, em nenhum cartão da tela. 0 desliga.', dataTeste: 'ap-repetido', aoMudar: v => mudar(x => { x.aparencia.motor = { ...motorDoPerfil(x), ignorarRepetidoMs: motorEmFaixa(v) }; }) }), campo({ rotulo: 'Valer ao soltar', tipo: 'interruptor', valor: motorDoPerfil(r).valerAoSoltar, ajuda: 'O toque vale quando o dedo sai da tela, não quando encosta.', dataTeste: 'ap-soltar', aoMudar: v => mudar(x => { x.aparencia.motor = { ...motorDoPerfil(x), valerAoSoltar: v === true }; }) }),
      el('h3', {}, 'Voz'), campo({ rotulo: 'Fonte', tipo: 'opcao', valor: r.voz.fonte, dataTeste: 'voz-fonte', opcoes: [['gravada', 'Gravada'], ['aparelho', 'Do aparelho']], aoMudar: v => mudar(x => { x.voz.fonte = v; }) }), campo({ rotulo: 'Voz do aparelho', tipo: 'opcao', valor: r.voz.vozAparelho, dataTeste: 'voz-aparelho', opcoes: [['', 'A voz em português do aparelho'], ...vozes.map(v => [v.nome, v.nome])], aoMudar: v => mudar(x => { x.voz.vozAparelho = v; }) }), !vozes.length ? el('p', { class: 'aviso-lugar', 'data-teste': 'sem-voz-pt' }, 'Este aparelho não tem voz em português instalada: aparece só a legenda. No Android, instale a voz em Configurações, Idioma, Saída de texto para fala.') : null,
      campo({ rotulo: 'Velocidade', tipo: 'faixa', valor: r.voz.velocidade, min: 0.5, max: 1.5, passo: 0.05, dataTeste: 'voz-velocidade', aoMudar: v => mudar(x => { x.voz.velocidade = v; }) }), campo({ rotulo: 'Volume', tipo: 'faixa', valor: r.voz.volume, min: 0, max: 1, passo: 0.05, dataTeste: 'voz-volume', aoMudar: v => mudar(x => { x.voz.volume = v; }) }), fieldJanela(r));
  };
  const fieldJanela = r => campo({ rotulo: 'Janela do adulto', tipo: 'faixa', valor: r.janelaAdultoMin, min: 5, max: 30, passo: 1, sufixo: ' min', dataTeste: 'janela-adulto', aoMudar: v => mudar(x => { x.janelaAdultoMin = v; }) });
  const versoes = async () => {
    const lista = (await listarVersoes(loja, perfilId)).sort((a, b) => b.n - a.n);
    return el('section', { class: 'bloco' }, lista.length ? lista.map(v => el('div', { class: 'versao', 'data-teste': 'versao-' + v.n }, el('strong', {}, 'Versão ' + v.n), el('span', {}, new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v.quando))), el('span', {}, 'Profissional'), el('p', {}, v.resumo || ''), el('p', {}, (v.partes || []).map(nomeParte).join(', ')), botao('Restaurar no rascunho', async () => { await restaurarVersao(loja, perfilId, v.n); limpar(corpo).append(el('section', { class: 'bloco' }, el('p', {}, 'A versão ' + v.n + ' está no rascunho. Publique para a criança ver.'))); }, { dataTeste: 'restaurar-' + v.n }))) : el('p', {}, 'Ainda não publicado.'));
  };
  const abrirPublicar = async () => {
    await loja.descarregar();
    const reg = await lerPerfil(loja, perfilId), problemas = validarParaPublicar(reg.rascunho);
    if (problemas.length) {
      const frase = c => mensagens[c] || idsRegistrados().map(ferramenta).find(f => f.mensagens && f.mensagens[c])?.mensagens[c] || c;
      limpar(corpo).append(el('section', { class: 'bloco' },
        el('ul', { 'data-teste': 'publicar-problemas' }, problemas.map(c => el('li', {}, frase(c))))));
      return;
    }
    let resumo = '';
    const partes = partesMudadas(reg.publicado, reg.rascunho);
    limpar(corpo).append(el('section', { class: 'bloco' }, el('h2', {}, 'O que muda para a criança:'), el('p', { 'data-teste': 'publicar-partes' }, partes.map(nomeParte).join(', ')), el('textarea', { rows: 4, maxlength: 500, 'data-teste': 'publicar-resumo', oninput: e => { resumo = e.target.value; } }), el('div', { class: 'linha-botoes' }, botao('Confirmar publicação', async () => { try { const n = await publicar(loja, perfilId, { papel: 'profissional', resumo }); await reconciliarTudo(loja, perfilId); /* a gravação da família de cartão que mudou de texto ou sumiu sai antes da limpeza de mídia */ await reconciliarVozDaFamilia(loja, perfilId); await limparMidiasSemUso(loja); limpar(corpo).append(el('p', { 'data-teste': 'publicado-ok' }, 'Publicado: versão ' + n + '.')); } catch (e) { if (e.problemas) abrirPublicar(); else telas.avisar('Não deu para publicar agora. Tente de novo.', 'erro-publicar'); } }, { dataTeste: 'publicar-confirmar', classe: 'botao-p cheio' }), botao('Cancelar', desenhar))));
  };
  await desenhar();
}
