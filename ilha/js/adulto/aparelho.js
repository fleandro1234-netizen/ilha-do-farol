import { el, botao } from '../nucleo/ui.js';
import { criarPinTela } from './pin-tela.js';
import { copiaDeSeguranca } from './arquivo-tela.js';
import { campo } from './campos.js';
import { COLECOES } from '../nucleo/loja.js';
import { VERSAO } from '../versao.js';

export async function abrirAparelho({ telas, loja, servico, papel, voltar, voltasPin }) {
  const raiz = el('div', { class: 'adulto', 'data-teste': 'aparelho' });
  const corpo = el('div', { class: 'painel-adulto' });
  // número do jeito brasileiro (0,1 MB; 10,0 GB); de 1 GB para cima, em GB
  const tamanho = n => {
    const gb = n >= 1024 ** 3;
    return (n / (gb ? 1024 ** 3 : 1024 ** 2)).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (gb ? ' GB' : ' MB');
  };
  const desenhar = async () => {
    let espaco = 'O aparelho não informa o espaço.';
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const e = await navigator.storage.estimate();
        espaco = 'Usando ' + tamanho(e.usage || 0) + ' de ' + tamanho(e.quota || 0);
      }
    } catch (e) { /* sem informação */ }
    const estado = servico.estado;
    const guardar = async () => { try { if (navigator.storage && navigator.storage.persist) estado.persistente = await navigator.storage.persist(); } catch (e) { estado.persistente = false; } await desenhar(); };
    const apagar = async () => {
      const listas = await Promise.all(COLECOES.map(c => loja.listar(c)));
      await loja.lote(listas.flatMap((itens, i) => itens.map(([chave]) => ({ tipo: 'del', colecao: COLECOES[i], chave }))));
      location.reload();
    };
    let frase = '';
    raiz.replaceChildren(el('div', { class: 'adulto-topo' }, el('div', {}, el('strong', {}, 'Aparelho'), el('span', {}, 'Área do adulto')), botao('Voltar', voltar, { dataTeste: 'aparelho-voltar' })), corpo);
    corpo.replaceChildren(
      el('section', { class: 'bloco', 'data-teste': 'aparelho-espaco' }, el('h2', {}, 'Espaço usado'), el('p', {}, espaco)),
      el('section', { class: 'bloco', 'data-teste': 'aparelho-persistir' }, el('h2', {}, 'Guardar para sempre'), el('p', {}, estado.persistente ? 'Guardado para sempre' : 'O aparelho pode apagar os dados se faltar espaço'), botao('Guardar para sempre', guardar)),
      !estado.instalado ? el('p', { class: 'aviso-lugar', 'data-teste': 'aviso-instalar' }, 'Para o iPad não apagar os dados, instale a Ilha na Tela de Início: Compartilhar, Adicionar à Tela de Início.') : null,
      el('section', { class: 'bloco', 'data-teste': 'aparelho-versao' }, el('h2', {}, 'Versão'), el('p', {}, 'Ilha do Farol, versão ' + VERSAO), estado.novaVersao ? [el('p', {}, 'Uma versão nova já está guardada.'), botao('Atualizar agora', () => servico.trocarAgora(), { dataTeste: 'atualizar-agora' })] : botao('Procurar versão nova', async () => { await servico.procurarVersao(); await desenhar(); }, { dataTeste: 'procurar-versao' })),
      el('section', { class: 'bloco', 'data-teste': 'aparelho-creditos' }, el('h2', {}, 'Créditos e licenças'), el('p', {}, 'Fonte Lexend: SIL Open Font License 1.1 (The Lexend Project Authors).'), el('p', {}, 'Arte e personagens: Ilha do Farol.'), el('p', {}, 'Voz das frases fixas: gravada com autorização da pessoa.'), el('p', {}, 'Pictogramas: Sergio Palao. Origem: ARASAAC (Governo de Aragão). Licença: CC BY-NC-SA.'), el('p', {}, 'Os pictogramas ficam em simbolos/LICENCA.md.')),
      papel === 'profissional' ? el('section', { class: 'bloco', 'data-teste': 'aparelho-copia' }, el('h2', {}, 'Cópia de segurança'),
        el('p', {}, 'Guarde os perfis fora deste aparelho. A cópia também traz o PIN de volta se ele for esquecido.'),
        botao('Cópia de segurança', () => copiaDeSeguranca({ telas, loja, voltar: () => abrirAparelho({ telas, loja, servico, papel, voltar, voltasPin }),
          aoRestaurar: async r => { if (r.some(x => x.perfilId === telas.app.perfilId)) telas.irPara('neutra'); await voltar(); } }), { dataTeste: 'abrir-copia' })) : null,
      papel === 'profissional' ? el('section', { class: 'bloco' }, botao('Trocar o PIN da profissional', async () => { await criarPinTela(telas, loja, 'profissional', voltasPin ? { iter: voltasPin } : {}); abrirAparelho({ telas, loja, servico, papel, voltar, voltasPin }); }, { dataTeste: 'trocar-pin' }), el('div', { class: 'confirmar', 'data-teste': 'form-apagar-tudo' }, el('p', {}, 'Isto apaga todos os perfis, versões, fotos, PINs e o estado de uso deste aparelho. Para confirmar, digite APAGAR TUDO:'), campo({ rotulo: 'Confirmação', tipo: 'texto', valor: frase, maximo: 20, dataTeste: 'apagar-tudo-frase', aoMudar: v => { frase = v; } }), el('p', { class: 'erro', 'data-teste': 'apagar-tudo-erro', hidden: true }), botao('Apagar tudo', async e => { if (frase !== 'APAGAR TUDO') { const erro = e.currentTarget.parentElement.querySelector('[data-teste="apagar-tudo-erro"]'); erro.hidden = false; erro.textContent = 'A frase não bate.'; return; } await apagar(); }, { dataTeste: 'apagar-tudo-confirmar', classe: 'botao-p perigo' }))) : null);
    telas.abrirCamadaAdulto(raiz);
  };
  await desenhar();
}
