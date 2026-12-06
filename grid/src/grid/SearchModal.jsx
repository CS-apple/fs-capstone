import { useState } from 'react'
import { useGame } from '../GameContext/GameContext'

const MAX_RESULTS = 5

export default function SearchModal() {
  const {
    activeCell,
    searchActive,
    closeSearchModal,
    selectBattler,
    battlerList,
  } = useGame();

  const [query, setQuery] = useState('')
  const [selectedBattler, setSelectedBattler] = useState(null)
  const [error, setError] = useState(null)

  const results = !query.trim() || selectedBattler
    ? []
    : (battlerList ?? []).filter(b => b.name.toLowerCase().includes(query.toLowerCase())).slice(0, MAX_RESULTS)

  function handleSelectedBattler(battler) {
    setSelectedBattler(battler)
    setQuery(battler.name)
    setError(null)
  }

  function reset() {
    setQuery('')
    setSelectedBattler(null)
    setError(null)
  }

  function handleClose() {
    reset()
    closeSearchModal()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    const targetBattler = selectedBattler || (battlerList ?? []).find(b => b.name.toLowerCase() === query.trim().toLowerCase())
    if (!targetBattler) {
      setError("Battler not found — pick one from the list")
      return
    }

    // selectBattler closes the modal when the guess is recorded; on failure it stays open to retry
    const recorded = await selectBattler(activeCell.rowId, activeCell.colId, targetBattler)
    if (recorded) reset()
  }

  if (!searchActive) return null

  return (
    <div
      className='ModalBKG fixed inset-0 z-50 bg-[#050505]/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in'
      onClick={handleClose}
    >
      <div
        className='glass-card w-full max-w-md p-6 bg-surface-elevated border border-border-glass shadow-2xl relative flex flex-col gap-4'
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="font-accent text-sm text-gray-300 flex flex-col gap-2">
            <span className="font-display text-lg tracking-wide uppercase text-white">
              Search Battler
            </span>
            <span className="text-xs text-gray-400">
              ({activeCell?.rowId},{activeCell?.colId})
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setSelectedBattler(null)
                setError(null)
              }}
              placeholder=" Search a Roast Battler"
              autoFocus
              className="w-full bg-surface-card border border-border-glass focus:border-brand-red rounded-lg px-4 py-3 text-white placeholder-gray-500 font-sans text-sm outline-none transition-colors"
            />
          </label>
          {error && <p className="text-xs text-red-400">{error}</p>}
          {results.length > 0 && (
            <ul className="max-h-60 overflow-y-auto custom-scrollbar flex flex-col gap-1 bg-surface-card border border-border-glass rounded-lg p-1">
              {results.map((battler) => (
                <li
                  key={battler.id}
                  onClick={() => handleSelectedBattler(battler)}
                  className="px-3 py-2.5 rounded-md text-sm font-sans text-gray-200 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
                >
                  {battler.name}
                </li>
              ))}
            </ul>
          )}
          <button
            type="submit"
            className="slanted-red w-full py-3 font-display uppercase tracking-wider text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer mt-2"
          >
            Submit
          </button>
        </form>
        <button
          className="w-full py-2 px-4 rounded-lg bg-white/5 hover:bg-white/10 border border-border-glass text-gray-400 hover:text-white font-accent text-xs uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center gap-2"
          type="button"
          onClick={handleClose}
        >
          ❌ Close
        </button>
      </div>
    </div>
  )
}
