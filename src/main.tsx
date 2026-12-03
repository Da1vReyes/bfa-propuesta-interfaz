import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PropuestaBfa } from './features/bfa/propuesta/PropuestaBfa';
import { PropuestaBfaApi } from './features/bfa/propuesta/PropuestaBfaApi';
import { usaApi } from './features/bfa/propuesta/api';
import './styles.css';

const element = document.getElementById('root');
if (!element) throw new Error('No se encontró el contenedor raíz');

createRoot(element).render(
  <StrictMode>{usaApi ? <PropuestaBfaApi /> : <PropuestaBfa />}</StrictMode>,
);
