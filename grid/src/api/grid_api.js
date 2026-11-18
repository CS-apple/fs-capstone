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

export async function generateValidGrid() {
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

// Returns { correct: boolean }, or {} if the request failed
export async function submitGuess({ battlerId, rowCategoryId, colCategoryId }) {
  try {
    const response = await fetch(`${API}/grid`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ battlerId, rowCategoryId, colCategoryId }),
    });
    return await response.json();
  } catch (err) {
    console.error(err);
    return {};
  }
}
