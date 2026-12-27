import { createRoot } from 'react-dom/client';
import { initLang } from './i18n.ts';
import './style.css';
import './touch.css';
import { App } from './ui/App.tsx';

initLang();
createRoot(document.getElementById('root')!).render(<App />);
