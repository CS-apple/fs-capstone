// Correct count, with the rarity score beside it as the second result.
// `rarity` is undefined while loading, null if it failed, else { score, final }.
export default function Score({ correct, total, rarity }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <p className="font-display text-4xl sm:text-5xl tracking-wide text-white tabular-nums">
        {correct}/{total}
      </p>
      <div aria-live="polite">
        <h3 className="font-display text-xl uppercase tracking-wide text-white">
          {rarity === null ? (
            'Rarity unavailable'
          ) : (
            <>
              Rarity: <span className="text-brand-red tabular-nums">{rarity ? rarity.score : '…'}</span>
            </>
          )}
        </h3>
        {rarity && (
          <p className="font-sans text-xs text-gray-400">
            Lower is rarer. {rarity.final ? 'Final.' : 'Updates as others play today.'}
          </p>
        )}
      </div>
    </div>
  )
}
