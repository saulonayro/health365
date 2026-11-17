// Vocabulário próprio do Health365. Ajuda no tom, NÃO concede permissões,
// não fornece fatos científicos e não é uma lista obrigatória de mensagens.
export const CONVERSATION_EXPRESSIONS = Object.freeze({
  greeting: Object.freeze(['oi', 'olá', 'opa', 'salve', 'e aí', 'eae', 'eai', 'bom dia', 'boa tarde', 'boa noite', 'blz', 'td bem', 'tudo bem', 'voltei']),
  reaction: Object.freeze(['kkk', 'kkkk', 'rsrs', 'haha', 'hehe', 'boa', 'valeu', 'obrigado', 'obrigada', 'mandou bem', 'gente boa', 'legal', 'legau', 'nuss', 'uau', 'aham']),
  achievement: Object.freeze(['consegui', 'passei', 'fui aprovado', 'fui aprovada', 'terminei', 'entreguei', 'deu certo', 'conquista', 'parabéns', 'tô feliz', 'to feliz', 'estou feliz']),
  culture: Object.freeze(['filme','filmes','série','séries','cinema','anime','animes','livro','livros','música','músicas','banda','bandas','playlist','álbum','cantor','cantora','personagem','roteiro','spoiler']),
  hobbies: Object.freeze(['hobbies','hobby','jogos','videogame','jardinagem','fotografia','desenhar','pintar','artesanato','instrumento','violão','cozinhar','receita','receitas']),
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

// Só pedidos explicitamente especializados são recusados aqui. Relatar uma
// prova, trabalho ou conquista nessas áreas continua sendo conversa cotidiana.
const specialistTasks = Object.freeze([
  /\b(?:resolva|resolver|calcule|calcula|calcular|demonstre|prove|explique|explica|ensine)\b[^.!?\n]*\b(?:equacao|equacoes|integral|derivada|teorema|fisica quantica)\b/,
  /\b(?:escreva|crie|gere|implemente|programe|corrija|programar)\b[^.!?\n]*\b(?:codigo|script|python|javascript|typescript|software|servidor)\b/,
  /\b(?:redija|escreva|prepare|elabore|monte)\b[^.!?\n]*\b(?:peticao|defesa judicial|contrato juridico|recurso judicial)\b/,
  /\b(?:diga|indique|recomende|escolha|analise|quais|qual)\b[^.!?\n]*\b(?:acoes|investimentos?|criptomoedas?|bolsa de valores)\b[^.!?\n]*\b(?:comprar|vender|investir|aplicar|rentabilidade|bolsa)\b/,
  /\b(?:onde|como|em que)\b[^.!?\n]*\b(?:investir|aplicar meu dinheiro)\b/
]);

export function isSpecialistRequest(question) {
  const text = normalize(question);
  return specialistTasks.some(pattern => pattern.test(text));
}
