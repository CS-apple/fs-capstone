import { useCallback, useRef, useState } from 'react';

// Everything the game keeps in the browser lives under this one key.
// Shape and rules: specs/local-game-state.md
export const STORAGE_KEY = 'rbl_immaculate_grid_v1';
const VERSION = 1;

function emptyStats() {
  return {
    gamesPlayed: 0,
    gamesCompleted: 0,
    totalCorrectCells: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastCompletedDate: null,
  };
}

function emptyState() {
  return { version: VERSION, rulesSeen: false, game: null, stats: emptyStats() };
}

// Missing, corrupt or wrong-version data all read as an empty state, which the next write replaces.
function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.version !== VERSION) return emptyState();
    return {
      version: VERSION,
      rulesSeen: parsed.rulesSeen === true,
      game: parsed.game && typeof parsed.game === 'object' ? parsed.game : null,
      stats: { ...emptyStats(), ...(parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {}) },
    };
  } catch {
    return emptyState();
  }
}

// Storage can be unavailable (private mode, full, blocked). The game still plays; nothing is saved.
function writeStored(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // ignore
  }
}

// "YYYY-MM-DD" of the day before `date`, computed in UTC so the device time zone can't shift it.
function previousDay(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

export function useGridGameState() {
  const [stored, setStored] = useState(readStored);
  // Callbacks read the latest value from here so two writes in one tick don't lose each other.
  const storedRef = useRef(stored);

  const commit = useCallback((next) => {
    storedRef.current = next;
    setStored(next);
    writeStored(next);
  }, []);

  // Saves an in-progress game. The first save for a grid counts it as played.
  const saveGame = useCallback((game) => {
    const current = storedRef.current;
    const isNewGrid = current.game?.gridId !== game.gridId;
    commit({
      ...current,
      game,
      stats: isNewGrid ? { ...current.stats, gamesPlayed: current.stats.gamesPlayed + 1 } : current.stats,
    });
  }, [commit]);

  // Marks the game finished and applies the END stats, once per grid.
  const completeGame = useCallback((game) => {
    const current = storedRef.current;
    const sameGrid = current.game?.gridId === game.gridId;
    if (sameGrid && current.game.completed) return;

    const stats = { ...current.stats };
    if (!sameGrid) stats.gamesPlayed += 1; // gave up without guessing
    stats.gamesCompleted += 1;
    stats.totalCorrectCells += Object.values(game.scoredCells ?? game.cells).filter((cell) => cell.correct).length;
    stats.currentStreak = stats.lastCompletedDate === previousDay(game.gridDate) ? stats.currentStreak + 1 : 1;
    stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
    stats.lastCompletedDate = game.gridDate;

    commit({ ...current, game: { ...game, completed: true }, stats });
  }, [commit]);

  const markRulesSeen = useCallback(() => {
    if (storedRef.current.rulesSeen) return;
    commit({ ...storedRef.current, rulesSeen: true });
  }, [commit]);

  const getStoredGame = useCallback(() => storedRef.current.game, []);

  return { stored, getStoredGame, saveGame, completeGame, markRulesSeen };
}
