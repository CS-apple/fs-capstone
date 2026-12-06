import { useGame } from '../GameContext/GameContext';

// Empty and wrong cells can be guessed (a wrong guess can be retried); correct cells lock.
// After the game ends they stay clickable for practice guesses, which aren't scored.
// A correct practice guess (one that isn't in the board captured at END) is shown in grey;
// a wrong practice guess looks like any other wrong guess.
export default function GridCell({ rowCategoryId, colCategoryId }) {
  const { openSearchModal, cellState, scoredCells, gameState } = useGame()

  const cellKey = `${rowCategoryId},${colCategoryId}`
  const cellData = cellState[cellKey]
  const playable = gameState !== null
  const handleClick = () => openSearchModal(rowCategoryId, colCategoryId)

  if (cellData?.correct) {
    const practice = scoredCells !== null && !scoredCells[cellKey]?.correct
    return (
      <div className="aspect-square relative flex items-center justify-center">
        <div
          className={`${practice ? "cell-practice" : "cell-correct"} w-full h-full rounded-lg overflow-hidden flex flex-col items-center justify-center p-2 relative animate-fade-in`}
          title={practice ? "Practice guess (not scored)" : undefined}
        >
          <img
            src={cellData.battler.image_url}
            alt=""
            className={`rounded-lg absolute inset-0 w-full h-full object-cover ${practice ? "opacity-50 grayscale" : "opacity-80"}`} />
          <div className="w-full h-full rounded-lg flex flex-col items-center justify-center p-2 relative animate-fade-in bg-red-950/20">
            <span className="font-accent text-xs font-bold text-white-400 text-center line-clamp-2 px-1">{cellData.battler.name}</span>
          </div>
        </div>
      </div>
    )
  }

  if (cellData) {
    const wrongClasses = "cell-incorrect w-full h-full rounded-lg flex flex-col items-center justify-center p-2 relative animate-fade-in bg-red-950/20"
    const name = (
      <span className="text-[0.625rem] sm:text-xs text-red-500 uppercase tracking-wide leading-tight text-center break-words min-w-0">{cellData.battler.name}</span>
    )
    return (
      <div className="aspect-square relative flex items-center justify-center">
        {playable ? (
          <button
            type="button"
            onClick={handleClick}
            className={`${wrongClasses} border border-transparent hover:border-brand-red/50 hover:bg-red-950/40 transition-all duration-200 cursor-pointer`}
            aria-label={`Wrong guess: ${cellData.battler.name}. Guess again`}
          >
            {name}
          </button>
        ) : (
          <div className={wrongClasses}>{name}</div>
        )}
      </div>
    )
  }

  return (
    <div className="aspect-square relative flex items-center justify-center">
      {playable ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full h-full rounded-lg bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.10)] border border-border-glass hover:border-brand-red/50 transition-all duration-200 flex items-center justify-center group cursor-pointer"
          aria-label="Select cell"
        >
          <span className="text-lg opacity-40 group-hover:opacity-100 group-hover:scale-110 transition-all">
            +
          </span>
        </button>
      ) : (
        <div className="w-full h-full rounded-lg bg-[rgba(255,255,255,0.05)] border border-border-glass" />
      )}
    </div>
  )
}
