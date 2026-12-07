import { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { getTodaysGrid, submitGuess, getBattlers } from '../api/grid_api';
import { useGridGameState } from './useGridGameState';

const GameContext = createContext(null);

export const STARTING_GUESSES = 9;
export const POINTS_CORRECT = 25;

// A stored game is only restored if it looks like the shape we write.
function isRestorable(game, grid) {
  return (
    game &&
    game.gridId === grid.id &&
    game.cells && typeof game.cells === 'object' &&
    Array.isArray(game.guesses)
  );
}

const countCorrect = (cells) => Object.values(cells).filter((cell) => cell.correct).length;

// cellState is keyed by `${rowId},${colId}` -> { correct: boolean, battler }: the latest guess per cell.
// guessLog is every recorded guess in order, including wrong ones later replaced by a retry.
// At END the board is captured in scoredCells and scored against that. The player can keep
// guessing afterwards for practice: those guesses update cellState but are logged with
// scored: false and never change the score or stats.
export function GameProvider({ children }) {
  const [grid, setGrid] = useState(null);
  const [battlerList, setBattlerList] = useState(null);
  const [gameState, setGameState] = useState(null); // null (loading) | "PLAY" | "END"
  const [searchActive, setSearchActive] = useState(false);
  const [activeCell, setActiveCell] = useState(null);
  const [cellState, setCellState] = useState({});
  const [guessLog, setGuessLog] = useState([]);
  const [scoredCells, setScoredCells] = useState(null); // board snapshot taken at END
  const [summaryActive, setSummaryActive] = useState(false);
  const submittingRef = useRef(false); // blocks a second guess while one is in flight
  const { stored, getStoredGame, saveGame, completeGame, markRulesSeen } = useGridGameState();

  useEffect(() => {
    async function initialize() {
      const todaysGrid = await getTodaysGrid();
      setGrid(todaysGrid);
      // Restore today's game if it's for this exact grid; otherwise start fresh.
      const saved = getStoredGame();
      if (todaysGrid && isRestorable(saved, todaysGrid)) {
        setCellState(saved.cells);
        setGuessLog(saved.guesses);
        if (saved.completed) setScoredCells(saved.scoredCells ?? saved.cells);
        setGameState(saved.completed ? "END" : "PLAY");
      } else {
        setGameState("PLAY");
      }
      // Cells render from the restored state, so the board doesn't wait for this.
      setBattlerList(await getBattlers());
    }
    initialize();
  }, [getStoredGame]);

  // Guesses left are derived from the scored guesses in the log, so they can't drift from it.
  const remainingAfter = (log) => Math.max(STARTING_GUESSES - log.filter((g) => g.scored !== false).length, 0);
  const guesses = remainingAfter(guessLog);

  // Only correct cells score; wrong guesses cost nothing. After END, practice guesses don't count.
  const score = useMemo(() => countCorrect(scoredCells ?? cellState) * POINTS_CORRECT, [scoredCells, cellState]);

  const buildGame = (cells, log, snapshot) => ({
    gridId: grid.id,
    gridDate: grid.date,
    guessesRemaining: remainingAfter(log),
    completed: snapshot !== null,
    cells,
    scoredCells: snapshot,
    guesses: log,
  });

  // Ends the game (out of guesses or Give up?): captures the board for scoring, records
  // stats and opens the summary. A restored finished game doesn't come through here, so
  // reloading doesn't reopen it. completeGame itself only counts a grid once.
  const endGame = () => {
    if (gameState === "END") return;
    setGameState("END");
    setScoredCells(cellState);
    if (grid) completeGame(buildGame(cellState, guessLog, cellState));
    setSummaryActive(true);
  };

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
    if (!activeCell || submittingRef.current || !gameState) return false;
    const cellKey = `${rowId},${colId}`;
    if (isBattlerUsed(battler)) {
      alert("you've already used this battler");
      return false;
    }
    if (guessLog.some((g) => g.cell === cellKey && g.battlerId === battler.id && !g.correct)) {
      alert("You already tried this battler here");
      return false;
    }

    const scored = gameState === "PLAY";
    submittingRef.current = true;
    try {
      const result = await submitGuess({ gridId: grid.id, rowCategoryId: rowId, colCategoryId: colId, battlerId: battler.id, scored });
      if (result.error) {
        alert("Couldn't submit your guess. Check your connection and try again.");
        return false;
      }
      const nextCells = {
        ...cellState,
        // Only what the board renders, so storage stays small.
        [cellKey]: {
          correct: result.correct,
          battler: { id: battler.id, name: battler.name, image_url: battler.image_url },
        },
      };
      const nextLog = [
        ...guessLog,
        {
          cell: cellKey,
          battlerId: battler.id,
          correct: result.correct,
          scored,
          guessedAt: new Date().toISOString(),
        },
      ];
      setCellState(nextCells);
      setGuessLog(nextLog);
      // Running out of guesses ends the game via the effect in RemainingGuesses.
      saveGame(buildGame(nextCells, nextLog, gameState === "END" ? scoredCells : null));
      closeSearchModal();
      return true;
    } finally {
      submittingRef.current = false;
    }
  };

  const gameOver = endGame;

  return (
    <GameContext.Provider
      value={{
        activeCell,
        grid,
        battlerList,
        cellState,
        scoredCells,
        guessLog,
        openSearchModal,
        closeSearchModal,
        selectBattler,
        guesses,
        gameOver,
        gameState,
        score,
        stats: stored.stats,
        searchActive,
        summaryActive,
        setSummaryActive,
        rulesSeen: stored.rulesSeen,
        markRulesSeen,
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
