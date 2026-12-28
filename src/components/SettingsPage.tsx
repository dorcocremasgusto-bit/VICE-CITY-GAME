import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Gamepad2,
  LogOut,
  Sliders,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import type { GameSettings, GraphicsQuality, ResolutionScale } from '../utils/gameSettings';
import {
  DELETE_CONFIRM_WORD,
  canDeleteAccount,
  type PlayerAccount,
} from '../utils/playerAccount';

interface SettingsPageProps {
  account: PlayerAccount;
  settings: GameSettings;
  onChangeSettings: (next: GameSettings) => void;
  onSignOut: () => void;
  onDeleteAccount: (
    acknowledged: boolean,
    confirmInput: string,
  ) => { ok: true } | { ok: false; error: string };
  onBack: () => void;
}

/**
 * Page Paramètres complète avec les 4 sections :
 * A. Paramètres du jeu (qualité, résolution, luminosité, volumes)
 * B. Commandes (sensibilité caméra, configuration, inversion axes)
 * C. Compte (informations, déconnexion)
 * D. Suppression du compte (confirmation définitive à 2 étapes)
 */
export function SettingsPage({
  account,
  settings,
  onChangeSettings,
  onSignOut,
  onDeleteAccount,
  onBack,
}: SettingsPageProps) {
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  const resetDeleteModal = () => {
    setDeleteStep(0);
    setAcknowledged(false);
    setConfirmWord('');
    setDeleteError(null);
  };

  const handleConfirmDelete = () => {
    const res = onDeleteAccount(acknowledged, confirmWord);
    if (!res.ok) {
      setDeleteError(res.error);
      return;
    }
    resetDeleteModal();
  };

  const qualities: Array<{ id: GraphicsQuality; label: string }> = [
    { id: 'low', label: 'Faible' },
    { id: 'medium', label: 'Moyenne' },
    { id: 'high', label: 'Élevée' },
  ];

  const resolutions: Array<{ scale: ResolutionScale; label: string }> = [
    { scale: 0.75, label: '75 % (Rapide)' },
    { scale: 1.0, label: '100 % (Native)' },
  ];

  const createdDate = new Date(account.createdAtIso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <main
      data-testid="stage-settings-page"
      aria-label="Paramètres VICE CITY"
      className="fixed inset-0 bg-[#08090e] text-white flex flex-col overflow-hidden animate-vice-fade-in"
    >
      {/* En-tête fixe */}
      <header className="shrink-0 flex items-center justify-between gap-4 px-4 py-3 sm:px-8 sm:py-3.5 border-b border-white/10 bg-[#0d0f16]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="settings-back-btn"
            onClick={onBack}
            aria-label="Retourner au menu principal"
            className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#161a26] hover:bg-[#202637] border border-white/15 text-xs sm:text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
          >
            <ArrowLeft className="w-4 h-4 text-[#38bdf8]" />
            <span>RETOUR</span>
          </button>
          <div>
            <h1 className="font-display font-bold tracking-[0.14em] text-base sm:text-lg text-white">
              PARAMÈTRES
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-400">
              Préférences appliquées et sauvegardées automatiquement
            </p>
          </div>
        </div>
      </header>

      {/* Corps défilable en 2 colonnes sur ordinateur/tablette */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-8 sm:py-5">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 pb-4">
          {/* A. PARAMÈTRES DU JEU */}
          <section className="rounded-2xl bg-[#11141d] border border-white/10 p-4 sm:p-4.5 space-y-3">
            <h2 className="flex items-center gap-2 font-display font-bold tracking-[0.12em] text-sm text-[#7dd3fc] uppercase">
              <Sliders className="w-4 h-4" />
              <span>A. Paramètres du jeu</span>
            </h2>

            <div className="space-y-2">
              <p className="text-xs text-slate-300 font-medium">Qualité graphique</p>
              <div className="grid grid-cols-3 gap-2">
                {qualities.map((q) => {
                  const active = settings.graphicsQuality === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      data-testid={`quality-${q.id}`}
                      aria-pressed={active}
                      onClick={() => update('graphicsQuality', q.id)}
                      className={`min-h-[38px] rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#10253a] border-[#38bdf8] text-white'
                          : 'bg-[#181c27] border-white/12 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-300 font-medium">Résolution de rendu</p>
              <div className="grid grid-cols-2 gap-2">
                {resolutions.map((r) => {
                  const active = settings.resolutionScale === r.scale;
                  return (
                    <button
                      key={r.scale}
                      type="button"
                      aria-pressed={active}
                      onClick={() => update('resolutionScale', r.scale)}
                      className={`min-h-[38px] rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#21153a] border-[#a855f7] text-white'
                          : 'bg-[#181c27] border-white/12 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="flex justify-between text-xs text-slate-300">
                <span>Luminosité</span>
                <span className="font-mono-num text-[#7dd3fc]">{settings.brightness} %</span>
              </label>
              <input
                type="range"
                min={70}
                max={130}
                step={1}
                value={settings.brightness}
                onChange={(e) => update('brightness', Number(e.target.value))}
                className="vice-slider"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex justify-between text-xs text-slate-300">
                <span>Volume général</span>
                <span className="font-mono-num text-slate-200">{settings.masterVolume} %</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={settings.masterVolume}
                onChange={(e) => update('masterVolume', Number(e.target.value))}
                className="vice-slider"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex justify-between text-xs text-slate-300">
                <span>Volume de la musique</span>
                <span className="font-mono-num text-slate-200">{settings.musicVolume} %</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={settings.musicVolume}
                onChange={(e) => update('musicVolume', Number(e.target.value))}
                className="vice-slider"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex justify-between text-xs text-slate-300">
                <span>Volume des effets sonores</span>
                <span className="font-mono-num text-slate-200">{settings.sfxVolume} %</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={settings.sfxVolume}
                onChange={(e) => update('sfxVolume', Number(e.target.value))}
                className="vice-slider"
              />
            </div>
          </section>

          {/* B. COMMANDES */}
          <section className="rounded-2xl bg-[#11141d] border border-white/10 p-4 sm:p-4.5 space-y-3">
            <h2 className="flex items-center gap-2 font-display font-bold tracking-[0.12em] text-sm text-[#c084fc] uppercase">
              <Gamepad2 className="w-4 h-4" />
              <span>B. Commandes</span>
            </h2>

            <div className="space-y-1.5">
              <label className="flex justify-between text-xs text-slate-300">
                <span>Sensibilité de la caméra</span>
                <span className="font-mono-num text-[#c084fc]">
                  {settings.cameraSensitivity.toFixed(1)}×
                </span>
              </label>
              <input
                type="range"
                min={0.4}
                max={1.8}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => update('cameraSensitivity', Number(e.target.value))}
                className="vice-slider"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <label className="flex items-center justify-between gap-3 rounded-xl bg-[#181c27] border border-white/10 px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs text-slate-200">Inverser l’axe horizontal (X)</span>
                <input
                  type="checkbox"
                  checked={settings.invertX}
                  onChange={(e) => update('invertX', e.target.checked)}
                  className="w-4 h-4 accent-[#38bdf8]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl bg-[#181c27] border border-white/10 px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs text-slate-200">Inverser l’axe vertical (Y)</span>
                <input
                  type="checkbox"
                  checked={settings.invertY}
                  onChange={(e) => update('invertY', e.target.checked)}
                  className="w-4 h-4 accent-[#a855f7]"
                />
              </label>
            </div>

            <div className="rounded-xl bg-[#161924] border border-white/10 p-3.5 space-y-2 text-xs">
              <p className="font-medium text-slate-200">Configuration des commandes</p>
              <dl className="space-y-1.5 text-slate-400">
                <div className="flex justify-between gap-2">
                  <dt>Rotation 360°</dt>
                  <dd className="text-slate-200">Glisser (souris / tactile)</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Zoom caméra</dt>
                  <dd className="text-slate-200">Molette / pincement</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Validation menu</dt>
                  <dd className="text-slate-200">Entrée / Espace</dd>
                </div>
              </dl>
            </div>
          </section>

          {/* C. COMPTE */}
          <section className="rounded-2xl bg-[#11141d] border border-white/10 p-4 sm:p-4.5 space-y-3">
            <h2 className="flex items-center gap-2 font-display font-bold tracking-[0.12em] text-sm text-[#38bdf8] uppercase">
              <UserCircle2 className="w-4 h-4" />
              <span>C. Compte</span>
            </h2>

            <dl className="divide-y divide-white/10 text-xs sm:text-sm">
              <div className="flex justify-between py-2 gap-3">
                <dt className="text-slate-400">Nom du personnage</dt>
                <dd className="text-white font-medium">{account.character.name}</dd>
              </div>
              <div className="flex justify-between py-2 gap-3">
                <dt className="text-slate-400">Identifiant unique</dt>
                <dd className="font-mono-num text-[#7dd3fc] tracking-wider">
                  {account.viceCityId}
                </dd>
              </div>
              <div className="flex justify-between py-2 gap-3">
                <dt className="text-slate-400">Niveau</dt>
                <dd className="font-mono-num text-white">Niveau {account.level}</dd>
              </div>
              <div className="flex justify-between py-2 gap-3">
                <dt className="text-slate-400">Créé le</dt>
                <dd className="text-white">{createdDate}</dd>
              </div>
              <div className="flex justify-between py-2 gap-3">
                <dt className="text-slate-400">Stockage</dt>
                <dd className="text-slate-200">Local (cet appareil)</dd>
              </div>
            </dl>

            <button
              type="button"
              data-testid="settings-signout-btn"
              onClick={onSignOut}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-white bg-[#1a2030] hover:bg-[#242c40] border border-white/15 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#38bdf8]" />
              <span>Déconnexion</span>
            </button>
          </section>

          {/* D. SUPPRESSION DU COMPTE */}
          <section className="rounded-2xl bg-[#191017] border border-[#ff3e9d]/35 p-4 sm:p-4.5 space-y-3">
            <h2 className="flex items-center gap-2 font-display font-bold tracking-[0.12em] text-sm text-[#ff6fb5] uppercase">
              <AlertTriangle className="w-4 h-4" />
              <span>D. Suppression du compte</span>
            </h2>

            <p className="text-xs text-slate-300 leading-relaxed">
              Cette action efface définitivement votre personnage, votre identifiant unique{' '}
              <span className="font-mono-num text-white">{account.viceCityId}</span>, votre niveau, vos soldes et votre progression enregistrés sur cet appareil.
            </p>

            <button
              type="button"
              data-testid="open-delete-account-btn"
              onClick={() => setDeleteStep(1)}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[#ff99ca] bg-[#2c1222] hover:bg-[#3f1830] border border-[#ff3e9d]/50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>SUPPRIMER MON COMPTE</span>
            </button>
          </section>
        </div>
      </div>

      {/* Double confirmation modale avant toute suppression définitive */}
      {deleteStep > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="delete-account-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141018] border border-[#ff3e9d]/55 p-6 space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
            <div className="flex items-center gap-2.5 text-[#ff6fb5]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="font-display font-bold tracking-wider text-base">
                {deleteStep === 1
                  ? 'Confirmation requise (1/2)'
                  : 'Confirmation définitive (2/2)'}
              </h2>
            </div>

            {deleteStep === 1 ? (
              <>
                <p className="text-sm text-slate-200 leading-relaxed">
                  Êtes-vous sûr de vouloir supprimer définitivement le compte de{' '}
                  <strong className="text-white">{account.character.name}</strong> (
                  <span className="font-mono-num text-[#7dd3fc]">{account.viceCityId}</span>) ?
                  Cette action est irréversible.
                </p>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={resetDeleteModal}
                    className="flex-1 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium bg-[#1f2432] hover:bg-[#2a3142] text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    data-testid="delete-step1-continue-btn"
                    onClick={() => setDeleteStep(2)}
                    className="flex-1 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold bg-[#7c1c48] hover:bg-[#9b2259] text-white border border-[#ff3e9d]/50 cursor-pointer"
                  >
                    Continuer
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Cochez la case ci-dessous et saisissez{' '}
                  <strong className="font-mono-num text-white">{DELETE_CONFIRM_WORD}</strong> pour
                  confirmer la suppression définitive.
                </p>

                <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="delete-ack-checkbox"
                    checked={acknowledged}
                    onChange={(e) => {
                      setAcknowledged(e.target.checked);
                      setDeleteError(null);
                    }}
                    className="mt-0.5 w-4 h-4 accent-[#ff3e9d]"
                  />
                  <span>
                    Je comprends que mon personnage, mon identifiant et ma progression seront
                    définitivement supprimés.
                  </span>
                </label>

                <input
                  type="text"
                  data-testid="delete-confirm-input"
                  value={confirmWord}
                  onChange={(e) => {
                    setConfirmWord(e.target.value);
                    setDeleteError(null);
                  }}
                  placeholder={`Tapez ${DELETE_CONFIRM_WORD}`}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0e0b12] border border-white/20 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-[#ff3e9d]"
                />

                {deleteError && (
                  <p role="alert" className="text-xs text-[#ff8ac3]">
                    {deleteError}
                  </p>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={resetDeleteModal}
                    className="flex-1 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium bg-[#1f2432] hover:bg-[#2a3142] text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    data-testid="delete-confirm-final-btn"
                    disabled={!canDeleteAccount(acknowledged, confirmWord)}
                    onClick={handleConfirmDelete}
                    className="flex-1 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold bg-[#be185d] hover:bg-[#db2777] disabled:opacity-40 disabled:cursor-not-allowed text-white cursor-pointer"
                  >
                    Supprimer définitivement
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
