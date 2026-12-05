import { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { getTodaysGrid, submitGuess, getBattlers } from '../api/grid_api';

const GameContext = createContext(null);

export const STARTING_GUESSES = 9;
export const POINTS_CORRECT = 25;
export const POINTS_WRONG = 10;

// cellState is keyed by `${rowId},${colId}` -> { correct: boolean, battler }
export function GameProvider({ children }) {
  const [grid, setGrid] = useState(null);
  const [battlerList, setBattlerList] = useState(null);
  const [gameState, setGameState] = useState(null); // null (loading) | "PLAY" | "END"
  const [searchActive, setSearchActive] = useState(false);
  const [activeCell, setActiveCell] = useState(null);
  const [cellState, setCellState] = useState({});
  const [guesses, setGuesses] = useState(STARTING_GUESSES);
  const [summaryActive, setSummaryActive] = useState(false);
  const submittingRef = useRef(false); // blocks a second guess while one is in flight

  useEffect(() => {
    async function initialize() {
      setGrid(await getTodaysGrid());
      setBattlerList(await getBattlers());
      setGameState("PLAY");
    }
    initialize();
  }, []);

  const score = useMemo(() => {
    let total = 0;
    for (const cell of Object.values(cellState)) {
      if (cell.correct) total += POINTS_CORRECT;
      else if (cell.correct === false) total -= POINTS_WRONG;
    }
    return Math.max(total, 0);
  }, [cellState]);

  const openSearchModal = (rowId, colId) => {
    setActiveCell({ rowId, colId });
    setSearchActive(true);
  };

  const closeSearchModal = () => {
    setActiveCell(null);
    setSearchActive(false);
  };

  // A battler can't be reused once they've been placed correctly
  const isBattlerUsed = (battler) =>
    Object.values(cellState).some((cell) => cell.correct && cell.battler.id === battler.id);

  // Returns true if the guess was recorded, false otherwise. A guess is only spent
  // once the server has answered, so a failed request leaves the player's guesses alone.
  const selectBattler = async (rowId, colId, battler) => {
    if (!activeCell || submittingRef.current) return false;
    if (isBattlerUsed(battler)) {
      alert("you've already used this battler");
      return false;
    }

    submittingRef.current = true;
    try {
      const result = await submitGuess({ gridId: grid.id, rowCategoryId: rowId, colCategoryId: colId, battlerId: battler.id });
      if (result.error) {
        alert("Couldn't submit your guess. Check your connection and try again.");
        return false;
      }
      setGuesses((prev) => prev - 1);
      setCellState((prev) => ({
        ...prev,
        [`${rowId},${colId}`]: { correct: result.correct, battler },
      }));
      closeSearchModal();
      return true;
    } finally {
      submittingRef.current = false;
    }
  };

  const gameOver = () => setGameState("END");

  return (
    <GameContext.Provider
      value={{
        activeCell,
        grid,
        battlerList,
        cellState,
        openSearchModal,
        closeSearchModal,
        selectBattler,
        guesses,
        gameOver,
        gameState,
        score,
        searchActive,
        summaryActive,
        setSummaryActive,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGame() {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
}
