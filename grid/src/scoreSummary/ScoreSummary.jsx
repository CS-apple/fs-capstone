import { useEffect, useRef, useState } from 'react'
import { useGame } from '../GameContext/GameContext'
import { formatShareDate, previousDay } from '../dates'
import { getGridRarity } from '../api/grid_api'
import { boardStatuses } from './shareText'
import { rarityScore } from './rarity'
import Score from './Score'
import SummaryBoard from './SummaryBoard'
import CopyResults from './CopyResults'
import TodaysStats from './TodaysStats'

const textButtonClass =
  'font-accent text-xs uppercase tracking-wider text-gray-400 hover:text-white underline cursor-pointer'

export default function ScoreSummary() {
  const { summaryActive, grid } = useGame()
  // The modal is mounted per opening, so it always starts on the result view.
  if (!summaryActive || !grid) return null
  return <SummaryModal />
}

function SummaryModal() {
  const { grid, scoredCells, stats, setSummaryActive } = useGame()
  const [view, setView] = useState('result') // "result" | "today"
  const closeBtnRef = useRef(null)
  const scrollRef = useRef(null)
  const close = () => setSummaryActive(false)

  useEffect(() => {
    closeBtnRef.current?.focus()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSummaryActive(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [setSummaryActive])

  const showView = (next) => {
    setView(next)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050505]/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-fade-in"
      onClick={close}
    >
      <div
        ref={scrollRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-title"
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scrollbar p-4 sm:p-6 bg-surface-elevated border border-border-glass shadow-2xl flex flex-col gap-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 id="summary-title" className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-white">
              RBL Immaculate Grid
            </h2>
            <p className="font-accent text-sm text-gray-400">{formatShareDate(grid.date)}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={close}
            aria-label="Close"
            className="w-8 h-8 shrink-0 rounded-full bg-white/5 hover:bg-white/10 border border-border-glass text-gray-400 hover:text-white cursor-pointer text-sm"
          >
            ✕
          </button>
        </header>

        {view === 'result' ? (
          <Result grid={grid} scoredCells={scoredCells} stats={stats} onKeepGuessing={close} onShowToday={() => showView('today')} />
        ) : (
          <>
            <button type="button" onClick={() => showView('result')} className={`${textButtonClass} self-start`}>
              Back to my results
            </button>
            <TodaysStats grid={grid} />
          </>
        )}
      </div>
    </div>
  )
}

function Result({ grid, scoredCells, stats, onKeepGuessing, onShowToday }) {
  // Mounted each time the result view opens, so the counts are fetched fresh.
  const [counts, setCounts] = useState(undefined) // undefined: loading, null: failed

  useEffect(() => {
    let ignore = false
    getGridRarity(grid.id).then((result) => {
      if (!ignore) setCounts(result)
    })
    return () => { ignore = true }
  }, [grid.id])

  const rarity = counts && { score: rarityScore(grid, scoredCells, counts), final: counts.final }
  const board = boardStatuses(grid, scoredCells)
  const total = board.flat().length
  const correct = board.flat().filter((status) => status === 'correct').length
  // A missed day breaks the streak, even though the stored number only changes at the next END.
  const streak = stats.lastCompletedDate < previousDay(grid.date) ? 0 : stats.currentStreak
  const statItems = [
    ['Played', stats.gamesPlayed],
    ['Completed', stats.gamesCompleted],
    ['Current streak', streak],
    ['Max streak', stats.maxStreak],
  ]

  return (
    <div className="flex flex-col items-center gap-5">
      <SummaryBoard board={board} />
      <Score correct={correct} total={total} rarity={rarity} />

      <dl className="w-full grid grid-cols-4 gap-2 text-center">
        {statItems.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="font-accent text-[0.625rem] sm:text-xs uppercase tracking-wide text-gray-400">{label}</dt>
            <dd className="font-display text-2xl text-white tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <CopyResults grid={grid} scoredCells={scoredCells} rarity={rarity?.score} />

      {correct < total && (
        <div className="w-full flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onKeepGuessing}
            className="slanted-red w-full py-3 text-sm tracking-wider hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
          >
            Keep guessing
          </button>
          <p className="font-sans text-xs text-gray-400 text-center">
            Practice guesses don't change your score or stats.
          </p>
        </div>
      )}

      <button type="button" onClick={onShowToday} className={textButtonClass}>
        See today's stats
      </button>
    </div>
  )
}
