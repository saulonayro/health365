module.exports = {
  content: ['./src/prisma/**/*.{js,jsx}'],
  corePlugins: { preflight: false },
  important: '#prisma-root',
  theme: {
    extend: {
      colors: { canvas: 'var(--ui-bg)', surface: 'var(--ui-surface)', ink: 'var(--ui-text)', muted: 'var(--ui-muted)', line: 'var(--ui-border)' },
      fontFamily: { sans: ['Segoe UI', 'system-ui', 'sans-serif'] }
    }
  }
};
