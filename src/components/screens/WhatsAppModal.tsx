import { GameEngine } from '../../engine/core/GameEngine';
import { SmartphoneModal } from './SmartphoneModal';

interface WhatsAppModalProps {
  engine?: GameEngine | null;
}

export function WhatsAppModal({ engine }: WhatsAppModalProps) {
  return <SmartphoneModal engine={engine} initialTab="messages" />;
}
