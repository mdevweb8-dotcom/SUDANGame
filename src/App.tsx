import { useEffect, useState } from 'react';
import { useGameStore } from './state/gameStore';
import { GameEngine } from './engine/core/GameEngine';
import { SplashScreen } from './components/screens/SplashScreen';
import { LoginScreen } from './components/screens/LoginScreen';
import { MainMenuScreen } from './components/screens/MainMenuScreen';
import { CharacterSelectScreen } from './components/screens/CharacterSelectScreen';
import { CharacterCreatorScreen } from './components/screens/CharacterCreatorScreen';
import { WorldLoadingScreen } from './components/screens/WorldLoadingScreen';
import { GameCanvas } from './components/viewport/GameCanvas';
import { GameHUD } from './components/hud/GameHUD';
import { DrivingHUD } from './components/hud/DrivingHUD';
import { MobileTouchControls } from './components/hud/MobileTouchControls';
import { PauseMenuModal } from './components/screens/PauseMenuModal';
import { SettingsModal } from './components/screens/SettingsModal';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { ExitConfirmModal } from './components/screens/ExitConfirmModal';
import { GarageModal } from './components/screens/GarageModal';
import { FuelStationModal } from './components/screens/FuelStationModal';
import { RepairShopModal } from './components/screens/RepairShopModal';
import { InventoryModal } from './components/screens/InventoryModal';
import { WardrobeModal } from './components/screens/WardrobeModal';
import { NpcDialogueModal } from './components/screens/NpcDialogueModal';
import { MultiplayerModal } from './components/screens/MultiplayerModal';
import { WhatsAppModal } from './components/screens/WhatsAppModal';
import { CharacterTestStudioModal } from './components/character/CharacterTestStudioModal';
import { ShopSalaryModal } from './components/screens/ShopSalaryModal';
import { ShopCustomerModal } from './components/screens/ShopCustomerModal';
import { ShopBossModal } from './components/screens/ShopBossModal';
import { ShopSupplierModal } from './components/screens/ShopSupplierModal';
import { ShopRegisterModal } from './components/screens/ShopRegisterModal';
import { DebtPaymentModal } from './components/screens/DebtPaymentModal';
import { BankBranchModal } from './components/screens/BankBranchModal';
import { SmartphoneModal } from './components/screens/SmartphoneModal';

if (typeof window !== 'undefined') {
  (window as unknown as { __GAME_STORE__?: typeof useGameStore }).__GAME_STORE__ = useGameStore;
}

export default function App() {
  const screen = useGameStore((s) => s.screen);
  const activeModal = useGameStore((s) => s.activeModal);
  const [engine, setEngine] = useState<GameEngine | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as unknown as { __SUDAN_ENGINE__?: GameEngine | null }).__SUDAN_ENGINE__ = engine;
    }
  }, [engine]);

  // Auto-save automatically whenever the browser tab, window, or mobile app closes or backgrounds
  useEffect(() => {
    const flushAutoSave = () => {
      try {
        if (engine) {
          engine.flushSaveNow();
        } else {
          useGameStore.getState().saveCurrentProgress();
        }
      } catch {
        // never throw inside unload/hide lifecycle
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushAutoSave();
      }
    };

    window.addEventListener('beforeunload', flushAutoSave);
    window.addEventListener('pagehide', flushAutoSave);
    window.addEventListener('blur', flushAutoSave);
    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('pause', flushAutoSave);

    return () => {
      window.removeEventListener('beforeunload', flushAutoSave);
      window.removeEventListener('pagehide', flushAutoSave);
      window.removeEventListener('blur', flushAutoSave);
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('pause', flushAutoSave);
    };
  }, [engine]);

  const isInWorldSession = screen === 'loading' || screen === 'playing';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e0c0a] text-[#f4efe6]">
      {screen === 'splash' && <SplashScreen />}
      {screen === 'login' && <LoginScreen />}
      {screen === 'mainMenu' && <MainMenuScreen />}
      {screen === 'charSelect' && <CharacterSelectScreen />}
      {screen === 'charCreator' && <CharacterCreatorScreen />}

      {isInWorldSession && (
        <>
          <GameCanvas onEngineReady={setEngine} />
          {screen === 'loading' && <WorldLoadingScreen />}
          {screen === 'playing' && (
            <>
              <GameHUD engine={engine} />
              <DrivingHUD engine={engine} />
              <MobileTouchControls engine={engine} />
            </>
          )}
        </>
      )}

      {/* Overlay Modals accessible cleanly from Menu or In-Game */}
      {activeModal === 'pause' && <PauseMenuModal engine={engine} />}
      {activeModal === 'settings' && <SettingsModal engine={engine} />}
      {activeModal === 'profile' && <ProfileScreen />}
      {activeModal === 'exitConfirm' && <ExitConfirmModal engine={engine} />}
      {activeModal === 'garage' && <GarageModal engine={engine} />}
      {activeModal === 'fuelStation' && <FuelStationModal engine={engine} />}
      {activeModal === 'repairShop' && <RepairShopModal engine={engine} />}
      {activeModal === 'inventory' && <InventoryModal engine={engine} />}
      {activeModal === 'wardrobe' && <WardrobeModal engine={engine} />}
      {activeModal === 'npcDialogue' && <NpcDialogueModal engine={engine} />}
      {activeModal === 'multiplayer' && <MultiplayerModal engine={engine} />}
      {activeModal === 'whatsapp' && <WhatsAppModal engine={engine} />}
      {activeModal === 'smartphone' && <SmartphoneModal engine={engine} />}
      {activeModal === 'bankBranch' && <BankBranchModal engine={engine} mode="branch" />}
      {activeModal === 'bankAtm' && <BankBranchModal engine={engine} mode="atm" />}
      {activeModal === 'characterTest' && <CharacterTestStudioModal />}
      {activeModal === 'shopSalary' && <ShopSalaryModal />}
      {activeModal === 'shopCustomer' && <ShopCustomerModal />}
      {activeModal === 'shopBoss' && <ShopBossModal />}
      {activeModal === 'shopSupplier' && <ShopSupplierModal />}
      {activeModal === 'shopRegister' && <ShopRegisterModal />}
      {activeModal === 'debtPayment' && <DebtPaymentModal />}
    </div>
  );
}
