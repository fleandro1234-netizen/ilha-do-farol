// Abertura da Ilha do Farol V2.
import { VERSAO } from './versao.js';

const raiz = document.getElementById('app');
const p = document.createElement('p');
p.className = 'carregando';
p.textContent = 'Carregando a Ilha do Farol ' + VERSAO;
raiz.replaceChildren(p);
