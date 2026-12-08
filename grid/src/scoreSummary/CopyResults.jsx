import { useEffect, useRef, useState } from 'react'
import { buildShareText } from './shareText'

// HANDOVER: replace with the deployed game URL.
const GAME_URL = window.location.origin

export default function CopyResults({ grid, scoredCells, rarity }) {
  const [status, setStatus] = useState('idle') // "idle" | "copied" | "manual"
  const textRef = useRef(null)
  const text = buildShareText(grid, scoredCells, GAME_URL, rarity)

  useEffect(() => {
    if (status === 'manual') textRef.current?.select()
    if (status !== 'copied') return
    const timer = setTimeout(() => setStatus('idle'), 2000)
    return () => clearTimeout(timer)
  }, [status])

  async function handleCopy() {
    try {
      // Throws if the clipboard is missing (e.g. plain http) as well as if it's refused.
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <div className="w-full flex flex-col gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className="w-full py-2.5 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-border-glass text-white font-accent text-sm uppercase tracking-wider transition-colors cursor-pointer"
      >
        <span aria-live="polite">{status === 'copied' ? 'Copied!' : 'Copy results'}</span>
      </button>
      {status === 'manual' && (
        <label className="flex flex-col gap-1 font-sans text-xs text-gray-400">
          Copy this text to share
          <textarea
            ref={textRef}
            readOnly
            value={text}
            rows={text.split('\n').length}
            onFocus={(e) => e.target.select()}
            className="w-full resize-none bg-surface-card border border-border-glass rounded-md p-2 text-sm text-white"
          />
        </label>
      )}
    </div>
  )
}
