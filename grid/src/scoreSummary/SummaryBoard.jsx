const STYLES = {
  correct: 'cell-correct',
  wrong: 'cell-incorrect',
  blank: 'bg-cell-empty border border-border-glass',
}

// The board captured at END, as color only, so it matches what gets shared.
// `board` comes from boardStatuses.
export default function SummaryBoard({ board }) {
  return (
    <div className="grid grid-cols-3 gap-2 w-40 sm:w-48">
      {board.flatMap((row, r) =>
        row.map((status, c) => (
          <div
            key={`${r},${c}`}
            role="img"
            aria-label={`Row ${r + 1}, column ${c + 1}: ${status}`}
            className={`aspect-square rounded-md ${STYLES[status]}`}
          />
        ))
      )}
    </div>
  )
}
