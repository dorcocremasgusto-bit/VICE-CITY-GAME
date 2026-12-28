import { useState } from 'react';
import { loadDraftCharacter } from '../utils/characterConfig';
import { loadGameSettings } from '../utils/gameSettings';
import {
  createOrUpdateAccountWithCharacter,
  getUsedViceCityIds,
  loadSavedAccount,
  type PlayerAccount,
} from '../utils/playerAccount';
import type { GameEnvironmentState } from '../utils/startupMachine';
import { OpenWorldCity } from './OpenWorldCity';

interface GameShellProps {
  environment: GameEnvironmentState | null;
  onReplayStartup: () => void;
}

/**
 * Coquille de jeu branchée directement sur le monde ouvert 3D jouable OpenWorldCity,
 * en conservant l'avatar personnalisé, le niveau, les pièces et les diamants sauvegardés.
 */
export function GameShell({ onReplayStartup }: GameShellProps) {
  const [settings] = useState(() => loadGameSettings());
  const [account] = useState<PlayerAccount>(() => {
    const saved = loadSavedAccount();
    if (saved) return saved;
    const draft = loadDraftCharacter('male');
    return createOrUpdateAccountWithCharacter(
      null,
      {
        ...draft,
        name: draft.name.trim().length >= 2 ? draft.name.trim() : 'Joueur Vice',
        savedAtIso: new Date().toISOString(),
      },
      getUsedViceCityIds(),
    );
  });

  return (
    <OpenWorldCity
      account={account}
      settings={settings}
      onBackToLobby={onReplayStartup}
    />
  );
}
