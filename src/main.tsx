import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/theme.css';
import './styles/layout.css';
import './styles/stage.css';
import './styles/mobile.css';
import './styles/apple.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App layoutMode="auto" />
  </StrictMode>,
);
