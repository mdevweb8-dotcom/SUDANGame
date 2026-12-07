import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { useGameStore } from './state/gameStore';

(window as unknown as { __GAME_STORE__?: typeof useGameStore }).__GAME_STORE__ = useGameStore;

createRoot(document.getElementById('root')!).render(<App />);
