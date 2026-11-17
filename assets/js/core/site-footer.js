// Rodapé informativo único. Marca e links públicos ficam no cabeçalho.
const footer = document.createElement('footer');
footer.className = 'site-footer';
footer.setAttribute('aria-label', 'Sobre o Health365');
const note = document.createElement('div'); note.className = 'site-footer__note';
const copyright = document.createElement('span'); copyright.textContent = `© ${new Date().getFullYear()} Health365 · Projeto acadêmico`;
const disclaimer = document.createElement('span'); disclaimer.textContent = 'Informações educativas. Não substitui orientação profissional.';
note.append(copyright, disclaimer); footer.append(note);
// A landing conserva seu fallback dentro do shell público, não diretamente no body.
const existing = [...document.querySelectorAll('body > footer, .landing-footer, .site-footer')];
if (existing.length) {
  existing[0].replaceWith(footer);
  existing.slice(1).forEach(duplicate => duplicate.remove());
} else document.body.append(footer);
