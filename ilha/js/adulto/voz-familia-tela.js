// Etapa 6, G1: tela 'Voz de <apelido>' da família, atrás do PIN do responsável. A família grava a voz de um cartão
// do Comunicar e do Eu Preciso e ajusta volume e velocidade, cada parte só se a profissional liberou. Tudo vai para
// a camada da família (nucleo/voz-familia.js), fora do perfil.
import { el, botao, figura } from '../nucleo/ui.js';
import { campo } from './campos.js';
import { criarCampoVoz } from './campo-voz.js';
import { pode } from '../nucleo/acesso.js';
import { lerPerfil } from '../nucleo/perfis.js';
import { ferramenta } from '../ferramentas/indice.js';
import {
  lerVozDaFamilia, gravarCartaoDaFamilia, gravarAjusteDaFamilia, cartoesDaOrigem, LIMITES_DO_AJUSTE,
} from '../nucleo/voz-familia.js';

const NOME_DA_ORIGEM = { rapido: 'Comunicar', preciso: null };

export async function abrirVozDaFamilia({ telas, loja, perfilId, voltar, campoVoz: campoDeFora }) {
  const raiz = el('div', { class: 'adulto', 'data-teste': 'familia-voz' });
  const corpo = el('div', { class: 'painel-adulto' });
  const campoVoz = campoDeFora || criarCampoVoz({ loja, perfilId, familia: true });
  let mexeu = false;
  const sair = async () => {
    // a criança ouve já: o perfil em uso abre de novo com a voz nova (volta ao menu dela)
    if (mexeu && telas.app.perfilId === perfilId) await telas.trocarPerfil(perfilId);
    await voltar();
  };
  const naoDeu = () => telas.avisar('Não deu para guardar agora. Tente de novo.', 'erro-voz-familia');

  const desenhar = async () => {
    const reg = await lerPerfil(loja, perfilId);
    const publicado = reg && reg.publicado;
    if (!publicado) { await voltar(); return; }
    const camada = await lerVozDaFamilia(loja, perfilId);
    const podeGravar = pode('responsavel', 'gravarVoz', publicado);
    const podeAjustar = pode('responsavel', 'ajustarVoz', publicado);
    const origens = ['rapido', ...(publicado.ferramentas.ligadas.includes('preciso') ? ['preciso'] : [])];

    const linha = (origem, c) => {
      const dt = 'familia-voz-' + origem + '-' + c.id;
      const e = camada.cartoes[origem + ':' + c.id];
      const valor = e && e.texto === c.texto ? e.voz : 'padrao';
      return el('div', { class: 'cartao-editor familia-voz-cartao', 'data-teste': dt + '-linha' },
        el('div', { class: 'familia-voz-cabeca' }, figura(c.figura, c.texto), el('strong', {}, c.texto)),
        // a voz da profissional manda: cartão que ela gravou ou deixou sem voz fica como ela deixou
        c.voz === 'padrao'
          ? campoVoz({ valor, dataTeste: dt, textoDoItem: c.texto, aoMudar: v => {
            mexeu = true;
            gravarCartaoDaFamilia(loja, perfilId, { origem, cartaoId: c.id, texto: c.texto, voz: v }).then(desenhar, naoDeu);
          } })
          : el('p', { class: 'ajuda', 'data-teste': dt + '-travado' },
            c.voz === 'calado' ? 'A profissional deixou este cartão sem voz.' : 'A profissional gravou a voz deste cartão. Fica a dela.'));
    };

    const base = publicado.voz;
    const ajuste = { ...camada.ajuste };
    const mudarAjuste = (nome, n) => {
      mexeu = true;
      ajuste[nome] = n;
      gravarAjusteDaFamilia(loja, perfilId, ajuste).catch(naoDeu);
    };
    const faixa = (nome, rotulo, passo) => {
      const [min, max] = LIMITES_DO_AJUSTE[nome];
      const valor = Math.min(max, Math.max(min, ajuste[nome] !== undefined ? ajuste[nome] : base[nome]));
      return campo({ rotulo, tipo: 'faixa', valor, min, max, passo, dataTeste: 'familia-voz-' + nome, aoMudar: n => mudarAjuste(nome, n) });
    };

    raiz.replaceChildren(el('div', { class: 'adulto-topo' },
      el('div', {}, el('strong', {}, 'Voz de ' + publicado.apelido), el('span', {}, 'Área do adulto')),
      botao('Voltar', sair, { dataTeste: 'familia-voz-voltar' })), corpo);
    corpo.replaceChildren(
      podeGravar ? el('section', { class: 'bloco', 'data-teste': 'familia-voz-cartoes' },
        el('h2', {}, 'Gravar a voz de um cartão'),
        el('p', {}, 'Grave a voz de vocês num cartão. Quando a criança tocar nele, ouve a gravação no lugar da voz de sempre.'),
        el('p', { class: 'ajuda' }, 'Se a profissional mudar o texto do cartão num arquivo novo, a gravação sai, porque dizia o texto antigo.'),
        // revisão da 2.6.0: o arquivo da profissional e a cópia de segurança não levam a camada da família
        el('p', { class: 'ajuda', 'data-teste': 'familia-voz-so-aqui' }, 'As gravações de vocês ficam só neste aparelho. Se trocar de tablet ou limpar os dados do navegador, elas se perdem e é preciso gravar de novo.'),
        origens.map(origem => [
          el('h3', {}, NOME_DA_ORIGEM[origem] || ferramenta(origem).nome),
          cartoesDaOrigem(publicado, origem).filter(Boolean).map(c => linha(origem, c)),
        ])) : null,
      podeAjustar ? el('section', { class: 'bloco', 'data-teste': 'familia-voz-ajuste' },
        el('h2', {}, 'Volume e velocidade'),
        faixa('volume', 'Volume', 0.05),
        faixa('velocidade', 'Velocidade', 0.05),
        el('p', { class: 'ajuda' }, 'A velocidade vale para a voz do aparelho e para as falas da Ilha. Uma gravação, de vocês ou da profissional, toca na velocidade em que foi gravada.'),
        botao('Voltar ao da profissional', () => {
          mexeu = true;
          gravarAjusteDaFamilia(loja, perfilId, {}).then(desenhar, naoDeu);
        }, { dataTeste: 'familia-voz-ajuste-profissional' })) : null,
      !podeGravar && !podeAjustar ? el('p', { class: 'vazio', 'data-teste': 'familia-voz-nada' }, 'A profissional não liberou a voz deste perfil.') : null);
    telas.abrirCamadaAdulto(raiz);
  };
  await desenhar();
}
