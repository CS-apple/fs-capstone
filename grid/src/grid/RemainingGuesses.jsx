import { useEffect } from 'react'
import { useGame } from '../GameContext/GameContext'

export default function RemainingGuesses() {

const {guesses, gameState,gameOver, setSummaryActive} = useGame()

function handleClick() {
  gameOver()
}


useEffect(()=>{
  if (guesses <= 0 && gameState !== "END" ) {
      gameOver() 
  }
},[guesses, gameState, gameOver])

  return (
    <div className="flex items-center gap-4 w-full">
       <h3 className="font-display uppercase tracking-wider text-lg sm:text-2xl text-white flex items-center gap-3 whitespace-nowrap" aria-live="polite">
        Guesses remaining
          <span className="slanted-red min-w-[2.5ch] px-3 sm:px-4 py-0.5 text-3xl sm:text-4xl font-display tracking-wider text-white text-center tabular-nums">
            {guesses}
          </span>
        </h3>
       {gameState==="END"
        ?
        <button 
        onClick={()=>{setSummaryActive(true)}}
        className=" w-full font-accent text-xs sm:text-sm uppercase tracking-wider px-3 py-2.5 rounded-md bg-white/10 hover:bg-white/20 text-white border border-border-glass transition-all duration-200 cursor-pointer shadow-md"
        >
          Score Summary
        </button>
        :
      <button className="flex-1 sm:flex-none sm:w-72 font-accent text-xs sm:text-sm uppercase tracking-wider px-3 py-2.5 rounded-md text-red-400 hover:text-white hover:bg-red-950/40 border border-red-500/30 transition-all duration-200 cursor-pointer" 
      onClick={handleClick}
      >
        Give up?
      </button>
       }   
    </div>
  )
}
