import { useGame } from '../GameContext/GameContext'

// Correct count and points. `score` is the placeholder until rarity scoring (Phase 5).
export default function Score({ correct, total }) {
  const { score } = useGame()

  return (
    <div className="flex flex-col items-center gap-1">
      <p className="font-display text-4xl sm:text-5xl tracking-wide text-white tabular-nums">
        {correct}/{total}
      </p>
      <h3 className="font-display text-xl uppercase tracking-wide text-white">
        You scored <span className="text-brand-red">{score}</span>
      </h3>
    </div>
  )
}
