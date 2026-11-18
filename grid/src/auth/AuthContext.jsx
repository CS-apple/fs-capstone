import { useContext, createContext, useState, useCallback } from "react";

const API = import.meta.env.VITE_API;

const AuthContext = createContext();

// Server sends errors as plain text and successes as JSON
async function parseResponse(response) {
  if (!response.ok) {
    throw new Error((await response.text()) || `Request failed (${response.status})`);
  }
  return response.json();
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);

  async function register(credentials) {
    const response = await fetch(`${API}/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    const result = await parseResponse(response);
    setToken(result.token);
  }

  async function login(credentials) {
    const response = await fetch(`${API}/users/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    const result = await parseResponse(response);
    setToken(result.token);
  }

  const getAccount = useCallback(async () => {
    const response = await fetch(`${API}/users/me`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    return parseResponse(response);
  }, [token]);

  function logout() {
    setToken(null);
  }

  const value = { register, logout, login, token, getAccount };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw Error("useAuth must be used within AuthProvider");
  return context;
}
