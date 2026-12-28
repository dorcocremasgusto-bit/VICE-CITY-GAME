import { RotateCw } from 'lucide-react';

/**
 * Rappel discret en haut de l'écran sur mobile tenu verticalement,
 * sans bloquer ni masquer la séquence de démarrage.
 */
export function LandscapeHint() {
  return (
    <div
      role="note"
      className="pointer-events-none fixed top-3 inset-x-0 z-30 flex justify-center px-4 [@media(orientation:landscape)]:hidden sm:hidden"
    >
      <p className="inline-flex items-center gap-2 text-xs text-slate-200/85 bg-black/55 px-3 py-1.5 rounded-lg">
        <RotateCw aria-hidden="true" className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
        <span>Mode paysage recommandé</span>
      </p>
    </div>
  );
}
