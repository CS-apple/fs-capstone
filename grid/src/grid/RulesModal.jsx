import { useEffect, useRef } from 'react'
import { useGame, STARTING_GUESSES } from '../GameContext/GameContext'

export default function RulesModal({ open, onClose, returnFocusRef }) {
  const { grid } = useGame()
  const closeBtnRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const returnTarget = returnFocusRef?.current
    closeBtnRef.current?.focus()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      returnTarget?.focus()
    }
  }, [open, onClose, returnFocusRef])

  if (!open) return null

  const size = grid ? `${grid.rowCategories.length}×${grid.colCategories.length} ` : ''

  return (
    <div
      className='ModalBKG fixed inset-0 z-50 bg-[#050505]/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in'
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-title"
        className='glass-card w-full max-w-md max-h-[85vh] overflow-y-auto custom-scrollbar p-6 bg-surface-elevated border border-border-glass shadow-2xl relative flex flex-col gap-4'
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="rules-title" className="font-display text-lg tracking-wide uppercase text-white">
          How to play
        </h3>
        <ul className="list-disc pl-5 flex flex-col gap-2 font-sans text-sm text-gray-300">
          <li>
            Fill each square of the {size}grid with a Roast Battle League battler who matches{' '}
            <strong className="text-white">both</strong> the row category and the column category.
          </li>
          <li>Click a square, search for a battler, and submit.</li>
          <li>
            You have <strong className="text-white">{STARTING_GUESSES} guesses</strong>. Each submission
            uses a guess, right or wrong.
          </li>
          <li>Wrong squares can be guessed again, which uses another guess.</li>
          <li>A battler you've already placed correctly can't be used again.</li>
          <li>
            <strong className="text-white">Rarity score:</strong> each correct square scores the percent
            of players who gave the same answer, and each wrong or blank square scores 100. Lower is
            better. Today's score can change until the next grid.
          </li>
          <li>
            The game ends when you run out of guesses or press <strong className="text-white">Give up?</strong>.
            Your board is scored as it stands then and your results open. Use{' '}
            <strong className="text-white">Score Summary</strong> to see them again.
          </li>
          <li>
            After that you can keep guessing for practice. Practice guesses don't change your score.
          </li>
        </ul>
        <button
          ref={closeBtnRef}
          className="w-full py-2 px-4 rounded-lg bg-white/5 hover:bg-white/10 border border-border-glass text-gray-400 hover:text-white font-accent text-xs uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center gap-2"
          type="button"
          onClick={onClose}
        >
          ❌ Close
        </button>
      </div>
    </div>
  )
}
