// Regra de acesso numa função só. Toda tela e toda faixa de adulto consulta pode(papel, acao, perfil).
export const ACOES = ['usar', 'verAdulto', 'darFicha', 'retirarFicha', 'confirmarTroca', 'organizarRotina',
  'marcarFeito', 'timer', 'pausarPararTimer', 'pedirMaisTempo', 'editarOpcoes', 'gravarVoz', 'ajustarVoz',
  'editarPerfil', 'trocarPerfil', 'exportar', 'apagar', 'atualizarPorArquivo'];

const PAPEIS = ['crianca', 'responsavel', 'profissional'];

export function pode(papel, acao, perfil) {
  if (!PAPEIS.includes(papel) || !ACOES.includes(acao)) return false;
  const cfg = (perfil && perfil.cfg) || {};
  const familia = (perfil && perfil.familia) || {};
  const permitirRetirar = !!(cfg.tesouro && cfg.tesouro.permitirRetirar === true);
  const quemMarca = cfg.rotina && Array.isArray(cfg.rotina.quemMarca) ? cfg.rotina.quemMarca : ['adulto'];
  const criancaControla = !!(cfg.tempo && cfg.tempo.criancaControla === true);

  if (acao === 'retirarFicha' && !permitirRetirar) return false; // trava 2: desligado em todo perfil novo

  if (papel === 'crianca') {
    if (acao === 'usar' || acao === 'pedirMaisTempo') return true;
    if (acao === 'marcarFeito') return quemMarca.includes('crianca');
    if (acao === 'pausarPararTimer') return criancaControla;
    return false;
  }
  if (papel === 'responsavel') {
    switch (acao) {
      case 'usar': case 'pedirMaisTempo': case 'atualizarPorArquivo': return true;
      case 'darFicha': return familia.darFicha === true;
      case 'retirarFicha': return familia.retirarFicha === true;
      case 'confirmarTroca': return familia.confirmarTroca === true;
      case 'organizarRotina': return familia.organizarRotina === true;
      case 'marcarFeito': return familia.organizarRotina === true && quemMarca.includes('adulto');
      case 'timer': case 'pausarPararTimer': return familia.timer === true;
      case 'editarOpcoes': return familia.editarOpcoes === true;
      case 'gravarVoz': return familia.gravarVoz === true;
      case 'ajustarVoz': return familia.ajustarVoz === true;
      default: return false; // verAdulto, editarPerfil, trocarPerfil, exportar, apagar
    }
  }
  // profissional
  if (acao === 'marcarFeito') return quemMarca.includes('adulto');
  return true;
}
