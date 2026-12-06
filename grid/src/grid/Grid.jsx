import { useCallback, useRef, useState } from 'react'
import GridBoard from './GridBoard'
import RemainingGuesses from './RemainingGuesses'
import SearchModal from './SearchModal'
import ScoreSummary from '../scoreSummary/ScoreSummary'
import RulesModal from './RulesModal'
import { useGame } from '../GameContext/GameContext'


export default function Grid() {
  const [rulesOpen, setRulesOpen] = useState(false)
  const rulesBtnRef = useRef(null)
  const { grid, rulesSeen, markRulesSeen } = useGame()
  // First visit: the rules open by themselves once the grid has loaded.
  const showRules = rulesOpen || (Boolean(grid) && !rulesSeen)
  const closeRules = useCallback(() => {
    setRulesOpen(false)
    markRulesSeen()
  }, [markRulesSeen])

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-6 py-4 animate-fade-in">
      <h2 className="font-display text-3xl sm:text-5xl uppercase tracking-wider text-center text-white mb-6 animate-fade-in">
        Play immaculate grid
      </h2>
      <section className="w-full min-w-0 max-w-3xl mx-auto flex flex-col items-center gap-6">
          <button type="button" ref={rulesBtnRef} onClick={() => setRulesOpen(true)} className="cursor-pointer font-accent text-xs uppercase tracking-wider text-gray-400 hover:text-white transition-colors border border-border-glass hover:border-white/30 px-3 py-1.5 rounded-md self-start">
          Rules
          </button>
            <RemainingGuesses />
            <GridBoard />
            <SearchModal />
            <ScoreSummary />
            <RulesModal open={showRules} onClose={closeRules} returnFocusRef={rulesBtnRef} />
      </section>
    </div>
  )
}
