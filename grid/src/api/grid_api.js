const API = import.meta.env.VITE_API;

export async function getBattlers() {
  try {
    const response = await fetch(`${API}/battlers`);
    return await response.json();
  } catch (err) {
    console.error(err);
  }
}

export async function getBattlerById(id) {
  try {
    const response = await fetch(`${API}/battlers/${id}`);
    return await response.json();
  } catch (err) {
    console.error(err);
  }
}

// Today's grid, shared by every player. Returns null if it couldn't be loaded.
export async function getTodaysGrid() {
  try {
    const response = await fetch(`${API}/grid`, {
      headers: {
        'Cache-Control': 'no-cache', // Prevents unwanted 304 caching issues
        'Pragma': 'no-cache',
      },
    });
    if (!response.ok) {
      throw new Error(`Server returned status ${response.status}`);
    }
    return await response.json();
  } catch (err) {
    console.error(err);
    return null;
  }
}

// Returns { correct: boolean } on success, or { error: string } if the request failed.
// Server errors are plain text, so check response.ok before parsing JSON.
// `scored` is true for guesses made during play, false for practice after END.
export async function submitGuess({ gridId, battlerId, rowCategoryId, colCategoryId, scored }) {
  try {
    const response = await fetch(`${API}/grid`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gridId, battlerId, rowCategoryId, colCategoryId, scored }),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Server returned status ${response.status}: ${text}`);
    }
    const data = await response.json();
    if (typeof data.correct !== "boolean") throw new Error("Unexpected response from server");
    return { correct: data.correct };
  } catch (err) {
    console.error(err);
    return { error: err.message };
  }
}

// Possible and most popular answers per cell. Only call after the game ends: it reveals
// answers. Returns null if it couldn't be loaded.
export async function getGridStats(gridId) {
  try {
    const response = await fetch(`${API}/grid/${gridId}/stats`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Server returned status ${response.status}`);
    return await response.json();
  } catch (err) {
    console.error(err);
    return null;
  }
}

// How often each battler was answered in each cell, for the rarity score. The counts
// reveal answers, so only call after the game ends. Returns null if it couldn't be loaded.
export async function getGridRarity(gridId) {
  try {
    const response = await fetch(`${API}/grid/${gridId}/rarity`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Server returned status ${response.status}`);
    return await response.json();
  } catch (err) {
    console.error(err);
    return null;
  }
}
