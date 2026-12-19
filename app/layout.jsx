import './globals.css'

export const metadata = {
  title: '新澳门六合彩｜九肖·尾数·头数·半波预测系统',
  description: '新澳门六合彩最近100期开奖、9生肖/8尾数/4头数/5半波各10套优化公式滚动回测与本地冻结档案',
}

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var mode = localStorage.getItem('macaujc-theme-mode') || 'auto';
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = mode === 'dark' || (mode === 'auto' && prefersDark);
    var root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    root.style.colorScheme = isDark ? 'dark' : 'light';
  } catch (e) {}
})();
`

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
