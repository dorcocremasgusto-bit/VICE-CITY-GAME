import { useEffect } from 'react';
import { CharacterStudioFlow } from './components/CharacterStudioFlow';
import { LandscapeHint } from './components/LandscapeHint';
import { LoadingScreen } from './components/LoadingScreen';
import { LogoIntro } from './components/LogoIntro';
import { useStartupSequence } from './hooks/useStartupSequence';

export default function App() {
  const {
    phase,
    percent,
    barFillRef,
    assetStatus,
    enterGame,
    replayStartup,
    markAssetState,
  } = useStartupSequence();

  // Permet aussi d'entrer avec Entrée ou Espace uniquement lorsque le chargement atteint 100 %.
  useEffect(() => {
    if (phase !== 'ready') {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        enterGame();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [phase, enterGame]);

  return (
    <div className="fixed inset-0 bg-black text-white overflow-hidden">
      {phase !== 'game' && <LandscapeHint />}

      {phase === 'logo' && (
        <LogoIntro
          loadState={assetStatus.logo}
          onLoad={() => markAssetState('logo', 'loaded')}
          onError={() => markAssetState('logo', 'error')}
        />
      )}

      {(phase === 'loading' || phase === 'ready' || phase === 'entering') && (
        <LoadingScreen
          phase={phase}
          percent={percent}
          barFillRef={barFillRef}
          keyArtState={assetStatus.keyArt}
          onKeyArtLoad={() => markAssetState('keyArt', 'loaded')}
          onKeyArtError={() => markAssetState('keyArt', 'error')}
          onEnter={enterGame}
        />
      )}

      {phase === 'game' && (
        <CharacterStudioFlow onReplayStartup={replayStartup} />
      )}
    </div>
  );
}
