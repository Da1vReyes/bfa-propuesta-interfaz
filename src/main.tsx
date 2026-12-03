import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PropuestaBfa } from './features/bfa/propuesta/PropuestaBfa';
import './styles.css';

const element = document.getElementById('root');
if (!element) throw new Error('No se encontró el contenedor raíz');

createRoot(element).render(
  <StrictMode>
    <PropuestaBfa />
  </StrictMode>,
);
