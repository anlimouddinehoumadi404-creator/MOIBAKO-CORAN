import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Service Worker registration and update prompt are managed centrally by useAppUpdates inside App.tsx
createRoot(document.getElementById('root')!).render(<App />);
