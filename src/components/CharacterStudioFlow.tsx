import { useLayoutEffect, useState } from 'react';
import {
  finalizeAndSaveCharacter,
  loadDraftCharacter,
  saveDraftCharacter,
  type CharacterGender,
  type CharacterProfile,
} from '../utils/characterConfig';
import {
  loadGameSettings,
  saveGameSettings,
  type GameSettings,
} from '../utils/gameSettings';
import {
  createOrUpdateAccountWithCharacter,
  deletePlayerAccountPermanently,
  getUsedViceCityIds,
  isSessionSignedOut,
  loadSavedAccount,
  resumeAccountSession,
  savePlayerAccount,
  signOutAccountSession,
  type PlayerAccount,
} from '../utils/playerAccount';
import { CharacterCustomizer } from './CharacterCustomizer';
import { CharacterSelectionRoom } from './CharacterSelectionRoom';
import { CityLoadingScreen } from './CityLoadingScreen';
import { MainMenuScreen } from './MainMenuScreen';
import { OpenWorldCity } from './OpenWorldCity';
import { ProfilePage } from './ProfilePage';
import { SettingsPage } from './SettingsPage';
import { SignedOutScreen } from './SignedOutScreen';

type StudioStep =
  | 'select'
  | 'customize-male'
  | 'customize-female'
  | 'main-menu'
  | 'profile'
  | 'settings'
  | 'city-loading'
  | 'world'
  | 'signed-out';

interface CharacterStudioFlowProps {
  onReplayStartup: () => void;
}

/**
 * Orchestre l’ensemble du parcours VICE CITY après le clic sur ENTRER DANS VICE CITY :
 * - Sélection (pièce noire et grise avec logo VICE CITY)
 * - Personnalisation masculine et féminine 3D totalement indépendantes
 * - Menu Principal V1 avec l’avatar GLB créé au centre, portefeuille et profil
 * - Page Profil complète (2 colonnes), Paramètres (4 sections), Déconnexion & Suppression 2 étapes
 * - Transition propre vers le monde (aucune fausse ville jouable)
 */
export function CharacterStudioFlow({ onReplayStartup }: CharacterStudioFlowProps) {
  const [initialAccount] = useState<PlayerAccount | null>(() => loadSavedAccount());
  const [account, setAccount] = useState<PlayerAccount | null>(initialAccount);
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [step, setStep] = useState<StudioStep>(() => {
    if (!initialAccount) return 'select';
    return isSessionSignedOut() ? 'signed-out' : 'main-menu';
  });
  const [maleProfile, setMaleProfile] = useState<CharacterProfile>(() =>
    loadDraftCharacter('male'),
  );
  const [femaleProfile, setFemaleProfile] = useState<CharacterProfile>(() =>
    loadDraftCharacter('female'),
  );

  useLayoutEffect(() => {
    const stateMap: Record<StudioStep, string> = {
      select: 'character-select',
      'customize-male': 'customize-male',
      'customize-female': 'customize-female',
      'main-menu': 'main-menu',
      profile: 'profile-page',
      settings: 'settings-page',
      'city-loading': 'city-loading',
      world: 'open-world',
      'signed-out': 'signed-out',
    };
    document.body.dataset.state = stateMap[step];
  }, [step]);

  const handleMaleChange = (next: CharacterProfile) => {
    setMaleProfile(next);
    saveDraftCharacter(next);
  };

  const handleFemaleChange = (next: CharacterProfile) => {
    setFemaleProfile(next);
    saveDraftCharacter(next);
  };

  const handleSelectGender = (gender: CharacterGender) => {
    setStep(gender === 'male' ? 'customize-male' : 'customize-female');
  };

  const handleLaunch = (profile: CharacterProfile): { ok: true } | { ok: false; error: string } => {
    const result = finalizeAndSaveCharacter(profile);
    if (!result.ok) {
      return result;
    }
    const nextAccount = createOrUpdateAccountWithCharacter(
      account,
      result.character,
      getUsedViceCityIds(),
    );
    savePlayerAccount(nextAccount);
    setAccount(nextAccount);
    setStep('main-menu');
    return { ok: true };
  };

  const handleChangeSettings = (next: GameSettings) => {
    setSettings(next);
    saveGameSettings(next);
  };

  const handleSignOut = () => {
    signOutAccountSession();
    setStep('signed-out');
  };

  const handleResumeSession = () => {
    resumeAccountSession();
    setStep('main-menu');
  };

  const handleDeleteAccount = (
    acknowledged: boolean,
    confirmInput: string,
  ): { ok: true } | { ok: false; error: string } => {
    const res = deletePlayerAccountPermanently(acknowledged, confirmInput);
    if (!res.ok) return res;
    setAccount(null);
    setMaleProfile(loadDraftCharacter('male'));
    setFemaleProfile(loadDraftCharacter('female'));
    setStep('select');
    return { ok: true };
  };

  if (step === 'select') {
    return (
      <CharacterSelectionRoom
        onSelectGender={handleSelectGender}
        onReplayStartup={onReplayStartup}
      />
    );
  }

  if (step === 'customize-male') {
    return (
      <CharacterCustomizer
        profile={maleProfile}
        onChange={handleMaleChange}
        onBack={() => setStep('select')}
        onLaunch={() => handleLaunch(maleProfile)}
      />
    );
  }

  if (step === 'customize-female') {
    return (
      <CharacterCustomizer
        profile={femaleProfile}
        onChange={handleFemaleChange}
        onBack={() => setStep('select')}
        onLaunch={() => handleLaunch(femaleProfile)}
      />
    );
  }

  if (!account) {
    return (
      <CharacterSelectionRoom
        onSelectGender={handleSelectGender}
        onReplayStartup={onReplayStartup}
      />
    );
  }

  if (step === 'profile') {
    return <ProfilePage account={account} onBack={() => setStep('main-menu')} />;
  }

  if (step === 'settings') {
    return (
      <SettingsPage
        account={account}
        settings={settings}
        onChangeSettings={handleChangeSettings}
        onSignOut={handleSignOut}
        onDeleteAccount={handleDeleteAccount}
        onBack={() => setStep('main-menu')}
      />
    );
  }

  if (step === 'city-loading') {
    return (
      <CityLoadingScreen
        account={account}
        settings={settings}
        onReady={() => setStep('world')}
      />
    );
  }

  if (step === 'world') {
    return (
      <OpenWorldCity
        account={account}
        settings={settings}
        onBackToLobby={() => setStep('main-menu')}
      />
    );
  }

  if (step === 'signed-out') {
    return (
      <SignedOutScreen
        account={account}
        onResumeSession={handleResumeSession}
        onOpenCharacterStudio={() => setStep('select')}
      />
    );
  }

  return (
    <MainMenuScreen
      account={account}
      settings={settings}
      onOpenProfile={() => setStep('profile')}
      onOpenSettings={() => setStep('settings')}
      onPlay={() => setStep('city-loading')}
      onExit={() => setStep('select')}
    />
  );
}
