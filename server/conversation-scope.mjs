// Vocabulário próprio do Health365. Ajuda no tom, NÃO concede permissões,
// não fornece fatos científicos e não é uma lista obrigatória de mensagens.
export const CONVERSATION_EXPRESSIONS = Object.freeze({
  greeting: Object.freeze(['oi', 'olá', 'opa', 'salve', 'e aí', 'eae', 'eai', 'bom dia', 'boa tarde', 'boa noite', 'blz', 'td bem', 'tudo bem', 'voltei']),
  reaction: Object.freeze(['kkk', 'kkkk', 'rsrs', 'haha', 'hehe', 'boa', 'valeu', 'obrigado', 'obrigada', 'mandou bem', 'gente boa', 'legal', 'legau', 'nuss', 'uau', 'aham']),
  achievement: Object.freeze(['consegui', 'passei', 'fui aprovado', 'fui aprovada', 'terminei', 'entreguei', 'deu certo', 'conquista', 'parabéns', 'tô feliz', 'to feliz', 'estou feliz']),
  culture: Object.freeze(['filme','filmes','série','séries','cinema','anime','animes','livro','livros','música','músicas','banda','bandas','playlist','álbum','cantor','cantora','personagem','roteiro','spoiler']),
  hobbies: Object.freeze(['hobbies','hobby','jogos','videogame','jardinagem','fotografia','desenhar','pintar','artesanato','instrumento','violão','cozinhar','receita','receitas']),
  technology: Object.freeze(['programação','programar','código','python','javascript','tecnologia','computador','software','internet']),
  learning: Object.freeze(['matemática','equação','física','química','ciência','história','geografia','filosofia','aprender','estudar']),
  creativity: Object.freeze(['escrever','redação','poema','história inventada','ideia','roteiro','revisar texto']),
  everyday: Object.freeze(['meu dia', 'queria contar', 'nem te conto', 'foi puxado', 'correria', 'dia difícil', 'pra baixo', 'rotina', 'organizar', 'estudos', 'hobby', 'lazer', 'tempo livre', 'conversar', 'desabafar', 'piada', 'brincadeira', 'apelido', 'pode continuar'])
});

const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const phrases = Object.entries(CONVERSATION_EXPRESSIONS).map(([kind, entries]) => [kind, entries.map(normalize)]);

export function conversationHint(question) {
  const text = ` ${normalize(question).replace(/[^\p{L}\p{N} ]/gu, ' ')} `;
  const match = phrases.find(([, entries]) => entries.some(phrase => text.includes(` ${phrase} `)));
  if (match) return match[0];
  if (/\b(?:k{2,}|(?:rs){2,}|(?:ha){2,}|(?:he){2,})\b/.test(text)) return 'reaction';
  return 'free'; // Ausência no dicionário NÃO significa assunto proibido.
}
