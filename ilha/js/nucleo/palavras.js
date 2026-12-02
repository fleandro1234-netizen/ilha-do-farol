// Lista de 1.024 palavras simples, sem acento e sem repetição, para a senha do arquivo .ilha.
// Cinco palavras sorteadas dão 50 bits (eram 4, 40 bits, até a 2.2.0: o arquivo antigo abre do mesmo jeito); o PBKDF2
// de 600 mil voltas do arquivo encarece cada tentativa.
// A ordem não muda entre versões: um arquivo antigo continua abrindo com a mesma senha.
export const PALAVRAS = Object.freeze([
  'gato', 'cachorro', 'cavalo', 'ovelha', 'cabra', 'galo', 'pato', 'ganso', 'peru', 'coelho', 'rato', 'esquilo',
  'tigre', 'urso', 'lobo', 'raposa', 'zebra', 'girafa', 'elefante', 'camelo', 'canguru', 'coala', 'panda', 'foca',
  'baleia', 'golfinho', 'polvo', 'siri', 'caranguejo', 'peixe', 'sapo', 'tartaruga', 'cobra', 'lagarto', 'lagartixa',
  'abelha', 'formiga', 'borboleta', 'besouro', 'grilo', 'joaninha', 'minhoca', 'caracol', 'aranha', 'coruja', 'arara',
  'papagaio', 'tucano', 'pombo', 'pardal', 'gaivota', 'pinguim', 'cisne', 'morcego', 'toupeira', 'castor', 'alce',
  'bisonte', 'potro', 'bezerro', 'carneiro', 'cordeiro', 'pintinho', 'filhote', 'ostra', 'marisco', 'tatu',
  'capivara', 'quati', 'sagui', 'periquito', 'codorna', 'avestruz', 'ema', 'flamingo', 'lontra', 'texugo', 'lebre',
  'cervo', 'gazela', 'leopardo', 'pantera', 'guepardo', 'hiena', 'touro', 'boi', 'javali', 'cegonha', 'garoupa',
  'sardinha', 'atum', 'truta', 'bagre', 'enguia', 'arraia', 'medusa', 'coral', 'jabuti', 'urubu', 'mamute',
  'dinossauro', 'iguana', 'salamandra', 'girino', 'cigarra', 'mariposa', 'cupim', 'vespa', 'marimbondo', 'andorinha',
  'pelicano', 'albatroz', 'corvo', 'gralha', 'lhama', 'alpaca', 'cavalinho', 'tainha', 'lambari', 'estrela', 'arroz',
  'leite', 'queijo', 'manteiga', 'ovo', 'bolo', 'biscoito', 'bolacha', 'pipoca', 'milho', 'batata', 'cenoura',
  'tomate', 'alface', 'couve', 'repolho', 'pepino', 'beterraba', 'cebola', 'alho', 'ervilha', 'lentilha', 'banana',
  'uva', 'laranja', 'morango', 'abacaxi', 'melancia', 'manga', 'pera', 'ameixa', 'caju', 'goiaba', 'coco', 'abacate',
  'cereja', 'framboesa', 'amora', 'pitanga', 'acerola', 'jabuticaba', 'caqui', 'figo', 'tangerina', 'mexerica',
  'carambola', 'damasco', 'mel', 'geleia', 'sopa', 'pizza', 'lanche', 'suco', 'chocolate', 'sorvete', 'pudim',
  'gelatina', 'iogurte', 'cereal', 'aveia', 'granola', 'panqueca', 'torrada', 'salada', 'frango', 'carne', 'tapioca',
  'cuscuz', 'polenta', 'farofa', 'pamonha', 'canjica', 'mingau', 'brigadeiro', 'cocada', 'pastel', 'coxinha',
  'empada', 'quibe', 'omelete', 'risoto', 'nhoque', 'lasanha', 'espaguete', 'molho', 'azeite', 'vinagre', 'sal',
  'canela', 'cravo', 'salsa', 'cebolinha', 'alecrim', 'louro', 'pimenta', 'gengibre', 'mostarda', 'maionese',
  'presunto', 'salsicha', 'castanha', 'amendoim', 'nozes', 'pistache', 'rapadura', 'bombom', 'caramelo', 'quindim',
  'rosca', 'broa', 'sonho', 'canudo', 'sol', 'lua', 'nuvem', 'chuva', 'vento', 'neve', 'gelo', 'mar', 'rio', 'lago',
  'praia', 'areia', 'onda', 'ilha', 'monte', 'morro', 'serra', 'vale', 'campo', 'floresta', 'mata', 'bosque', 'selva',
  'deserto', 'caverna', 'gruta', 'pedra', 'rocha', 'terra', 'barro', 'lama', 'folha', 'flor', 'galho', 'raiz',
  'semente', 'grama', 'capim', 'musgo', 'cacto', 'palmeira', 'coqueiro', 'pinheiro', 'rosa', 'girassol', 'margarida',
  'tulipa', 'violeta', 'jasmim', 'lavanda', 'bambu', 'trigo', 'cachoeira', 'riacho', 'fonte', 'lagoa', 'brejo',
  'colina', 'oceano', 'cabo', 'recife', 'duna', 'geleira', 'orvalho', 'neblina', 'brisa', 'garoa', 'granizo',
  'aurora', 'luar', 'cometa', 'planeta', 'foguete', 'astro', 'saturno', 'netuno', 'urano', 'marte', 'cascalho',
  'rochedo', 'enseada', 'costa', 'margem', 'nascente', 'horizonte', 'mesa', 'cadeira', 'cama', 'gaveta', 'porta',
  'janela', 'parede', 'teto', 'escada', 'tapete', 'cortina', 'almofada', 'coberta', 'toalha', 'sabonete', 'escova',
  'pente', 'espelho', 'copo', 'prato', 'garfo', 'faca', 'colher', 'panela', 'chaleira', 'caneca', 'jarra', 'garrafa',
  'balde', 'vassoura', 'rodo', 'pano', 'lixeira', 'cesta', 'caixa', 'bolsa', 'mochila', 'mala', 'chave', 'cadeado',
  'vela', 'lanterna', 'telefone', 'livro', 'caderno', 'caneta', 'borracha', 'tesoura', 'cola', 'papel', 'envelope',
  'carta', 'selo', 'mapa', 'globo', 'quadro', 'pincel', 'tinta', 'giz', 'lousa', 'bola', 'boneca', 'pipa', 'peteca',
  'carrinho', 'trem', 'barco', 'navio', 'bicicleta', 'patinete', 'carro', 'moto', 'trator', 'remo', 'apito', 'tambor',
  'flauta', 'piano', 'guitarra', 'sino', 'corneta', 'gaita', 'chocalho', 'pandeiro', 'sanfona', 'harpa', 'bateria',
  'tela', 'teclado', 'tomada', 'fio', 'agulha', 'linha', 'fita', 'corda', 'rede', 'gancho', 'prego', 'martelo',
  'serrote', 'alicate', 'parafuso', 'regador', 'enxada', 'ancinho', 'tijolo', 'telha', 'cimento', 'madeira', 'ferro',
  'vidro', 'metal', 'ouro', 'prata', 'cobre', 'bronze', 'cristal', 'diamante', 'rubi', 'esmeralda', 'safira', 'anel',
  'colar', 'brinco', 'pulseira', 'coroa', 'gorro', 'cachecol', 'luva', 'meia', 'sapato', 'chinelo', 'bota', 'camisa',
  'camiseta', 'blusa', 'casaco', 'jaqueta', 'bermuda', 'saia', 'vestido', 'pijama', 'cinto', 'gravata', 'avental',
  'uniforme', 'leque', 'cesto', 'cofre', 'bilhete', 'ingresso', 'convite', 'presente', 'pacote', 'embrulho', 'forno',
  'geladeira', 'pia', 'torneira', 'ralo', 'prateleira', 'estante', 'cabide', 'varal', 'prendedor', 'peneira', 'funil',
  'concha', 'rolo', 'forma', 'tigela', 'bandeja', 'pote', 'vasilha', 'tampa', 'rolha', 'guardanapo', 'talher',
  'pires', 'travessa', 'bule', 'jarro', 'vaso', 'abajur', 'lustre', 'poltrona', 'banqueta', 'persiana', 'esponja',
  'xampu', 'sacola', 'carteira', 'broche', 'botina', 'capa', 'capuz', 'azul', 'verde', 'amarelo', 'vermelho', 'roxo',
  'branco', 'preto', 'cinza', 'marrom', 'bege', 'dourado', 'prateado', 'turquesa', 'anil', 'creme', 'vinho',
  'magenta', 'casa', 'escola', 'parque', 'rua', 'cidade', 'vila', 'bairro', 'fazenda', 'jardim', 'quintal', 'horta',
  'pomar', 'cozinha', 'sala', 'quarto', 'banheiro', 'varanda', 'garagem', 'telhado', 'ponte', 'estrada', 'caminho',
  'trilha', 'porto', 'cais', 'farol', 'museu', 'teatro', 'cinema', 'circo', 'mercado', 'padaria', 'feira', 'loja',
  'banco', 'clube', 'piscina', 'quadra', 'castelo', 'torre', 'muralha', 'aldeia', 'cabana', 'barraca', 'tenda',
  'iglu', 'ninho', 'toca', 'colmeia', 'estufa', 'celeiro', 'moinho', 'hotel', 'quartel', 'mirante', 'nariz', 'boca',
  'olho', 'orelha', 'dente', 'cabelo', 'perna', 'joelho', 'dedo', 'ombro', 'barriga', 'testa', 'queixo', 'bochecha',
  'cotovelo', 'tornozelo', 'umbigo', 'alegre', 'calmo', 'feliz', 'bonito', 'grande', 'pequeno', 'alto', 'baixo',
  'largo', 'fino', 'grosso', 'macio', 'duro', 'liso', 'quente', 'frio', 'morno', 'doce', 'salgado', 'azedo', 'novo',
  'limpo', 'claro', 'escuro', 'leve', 'pesado', 'forte', 'lento', 'cheio', 'vazio', 'redondo', 'quadrado', 'comprido',
  'curto', 'gentil', 'amigo', 'valente', 'esperto', 'curioso', 'sereno', 'tranquilo', 'divertido', 'brilhante',
  'colorido', 'cheiroso', 'fofo', 'gelado', 'molhado', 'seco', 'firme', 'suave', 'sabido', 'sincero', 'honesto',
  'bondoso', 'carinhoso', 'educado', 'paciente', 'atento', 'livre', 'unido', 'junto', 'perto', 'longe', 'cedo',
  'tarde', 'sempre', 'hoje', 'ontem', 'cuidadoso', 'caprichoso', 'animado', 'contente', 'risonho', 'bacana', 'legal',
  'ligeiro', 'andar', 'correr', 'pular', 'nadar', 'voar', 'cantar', 'pintar', 'desenhar', 'brincar', 'jogar', 'ler',
  'escrever', 'comer', 'beber', 'dormir', 'sonhar', 'sorrir', 'rir', 'olhar', 'ouvir', 'falar', 'contar', 'somar',
  'plantar', 'regar', 'cozinhar', 'lavar', 'limpar', 'varrer', 'guardar', 'abrir', 'fechar', 'subir', 'descer',
  'girar', 'rodar', 'rolar', 'saltar', 'chutar', 'pegar', 'soltar', 'montar', 'construir', 'criar', 'inventar',
  'explorar', 'viajar', 'passear', 'visitar', 'chegar', 'partir', 'voltar', 'ficar', 'morar', 'crescer', 'aprender',
  'ensinar', 'ajudar', 'cuidar', 'dividir', 'trocar', 'achar', 'buscar', 'procurar', 'esconder', 'encontrar',
  'descobrir', 'pensar', 'lembrar', 'gostar', 'amar', 'querer', 'saber', 'conhecer', 'entender', 'mostrar', 'apontar',
  'tocar', 'assobiar', 'cochichar', 'piscar', 'acenar', 'sentar', 'deitar', 'levantar', 'esticar', 'dobrar', 'cortar',
  'furar', 'amarrar', 'costurar', 'tricotar', 'bordar', 'pescar', 'remar', 'velejar', 'surfar', 'patinar', 'escalar',
  'acampar', 'cavar', 'empurrar', 'puxar', 'carregar', 'levar', 'trazer', 'mandar', 'receber', 'entregar', 'enviar',
  'ligar', 'desligar', 'acender', 'apagar', 'esperar', 'descansar', 'relaxar', 'respirar', 'bocejar', 'imaginar',
  'fantasiar', 'festejar', 'comemorar', 'celebrar', 'festa', 'jogo', 'conto', 'poema', 'piada', 'brinquedo', 'enigma',
  'segredo', 'tesouro', 'aventura', 'viagem', 'passeio', 'domingo', 'segunda', 'quarta', 'quinta', 'sexta', 'janeiro',
  'fevereiro', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro', 'noite',
  'dia', 'semana', 'ano', 'hora', 'minuto', 'segundo', 'primavera', 'outono', 'inverno', 'dois', 'quatro', 'cinco',
  'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quinze', 'vinte', 'trinta', 'cem', 'mil', 'zero',
  'amizade', 'sorriso', 'carinho', 'alegria', 'risada', 'coragem', 'calma', 'paz', 'ideia', 'cor', 'ponto', 'seta',
  'letra', 'palavra', 'frase', 'nome', 'som', 'eco', 'ritmo', 'nota', 'canto', 'cantiga', 'roda', 'ciranda', 'mago',
  'fada', 'princesa', 'rei', 'rainha', 'cavaleiro', 'gigante', 'duende', 'sereia', 'pirata', 'astronauta', 'bombeiro',
  'padeiro', 'carteiro', 'pintor', 'cantor', 'piloto', 'marinheiro', 'pescador', 'jardineiro', 'cozinheiro',
  'professor', 'aluno', 'colega', 'vizinho', 'primo', 'tio', 'tia', 'menino', 'menina', 'turma', 'grupo', 'carrossel',
  'gangorra', 'dado', 'xadrez', 'dama', 'baralho', 'bolha', 'espuma', 'confete', 'serpentina', 'fantasia', 'bandeira',
  'medalha', 'futebol', 'basquete', 'corrida', 'salto', 'capoeira', 'golfe', 'hipismo', 'surfe', 'gol', 'raquete',
  'taco', 'placar', 'torcida', 'jipe', 'bonde', 'lancha', 'canoa', 'jangada', 'caiaque', 'submarino', 'planador',
  'patins', 'triciclo', 'carreta', 'charrete', 'natal', 'carnaval', 'arraial', 'pedal', 'dedal', 'mural', 'canal',
  'jornal', 'animal', 'sinal', 'final', 'cascavel', 'painel', 'cordel', 'anzol', 'barril', 'sul', 'norte', 'leste',
  'oeste', 'lugar', 'jantar', 'atlas', 'joia', 'boia', 'voo', 'lenda', 'cartola', 'varinha', 'violino', 'trompete',
  'tuba', 'xilofone', 'tamborim', 'berimbau', 'lima', 'limonada', 'laranjada', 'vitamina', 'tecido', 'piquenique',
  'sorveteria', 'pastelaria', 'quitanda', 'biblioteca', 'livraria', 'papelaria', 'sombra', 'brilho', 'luz', 'chama',
  'fogueira', 'lareira', 'caramujo', 'marreco', 'espiga', 'sabugo', 'palha', 'feno', 'tronco', 'casca', 'seiva',
  'resina', 'caixote', 'cuia', 'peixaria', 'navegar', 'pedalar', 'flutuar', 'mergulhar', 'boiar', 'campainha',
]);

// Senha de 5 palavras separadas por hífen. O sorteio vem por parâmetro (teste) e, no aparelho, do
// crypto.getRandomValues chamado pelo próprio objeto (solto, ele dá ERR_INVALID_THIS). 1.024 = 2^10: o resto da
// divisão não favorece nenhuma palavra.
export const PALAVRAS_DA_SENHA = 5;
export function gerarSenha(aleatorio = n => globalThis.crypto.getRandomValues(new Uint32Array(n))) {
  const sorteio = aleatorio(PALAVRAS_DA_SENHA);
  const palavras = [];
  for (let i = 0; i < PALAVRAS_DA_SENHA; i++) palavras.push(PALAVRAS[Number(sorteio[i]) % PALAVRAS.length]);
  return palavras.join('-');
}

// O adulto digita a senha como der: maiúscula, acento, espaço ou hífen viram a mesma senha.
export function normalizarSenha(texto) {
  if (typeof texto !== 'string') return '';
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean).join('-');
}
