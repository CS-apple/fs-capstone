import { Fragment, useEffect, useState } from 'react'
import { getGridStats } from '../api/grid_api'

const headerClass =
  'flex items-center justify-center text-center font-display text-[0.625rem] sm:text-xs uppercase tracking-wide leading-tight text-gray-400 break-words hyphens-auto min-w-0'

// A small 3x3 with the category names as headers; `renderCell(key)` fills each square.
function StatsGrid({ title, grid, renderCell }) {
  const columns = `minmax(3.5rem, 0.7fr) repeat(${grid.colCategories.length}, minmax(0, 1fr))`
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-display text-xl uppercase tracking-wider text-white">{title}</h3>
      <div style={{ gridTemplateColumns: columns }} className="grid gap-1.5">
        <div />
        {grid.colCategories.map((col) => (
          <div key={col.id} className={headerClass}>{col.displayName ?? col.name}</div>
        ))}
        {grid.rowCategories.map((row) => (
          <Fragment key={row.id}>
            <div className={headerClass}>{row.displayName ?? row.name}</div>
            {grid.colCategories.map((col) => (
              <div
                key={col.id}
                className="min-w-0 min-h-24 rounded-md bg-cell-empty border border-border-glass flex flex-col items-center justify-center gap-1 p-1 text-center"
              >
                {renderCell(`${row.id},${col.id}`)}
              </div>
            ))}
          </Fragment>
        ))}
      </div>
    </section>
  )
}

function Battler({ battler }) {
  return (
    <>
      <img src={battler.image_url} alt="" loading="lazy" className="w-10 h-10 rounded-md object-cover shrink-0" />
      <span className="font-accent text-[0.625rem] sm:text-xs leading-tight text-white break-words max-w-full">
        {battler.name}
      </span>
    </>
  )
}

// Mounted each time the view opens, so Most popular is fetched fresh.
export default function TodaysStats({ grid }) {
  const [data, setData] = useState(undefined) // undefined: loading, null: failed
  const [openCell, setOpenCell] = useState(null) // only one answer list at a time

  useEffect(() => {
    let ignore = false
    getGridStats(grid.id).then((result) => {
      if (!ignore) setData(result)
    })
    return () => { ignore = true }
  }, [grid.id])

  if (!data) {
    return (
      <p className="font-accent text-sm text-gray-400 text-center py-8">
        {data === undefined ? 'Loading…' : "Couldn't load today's stats."}
      </p>
    )
  }

  const renderAnswers = (key) => {
    const { count, battlers } = data.cells[key]
    const open = openCell === key
    return (
      <>
        {open ? (
          <ul className="w-full max-h-40 overflow-y-auto custom-scrollbar flex flex-col gap-2">
            {battlers.map((battler) => (
              <li key={battler.id} className="flex flex-col items-center gap-1">
                <Battler battler={battler} />
              </li>
            ))}
          </ul>
        ) : (
          <span className="font-display text-2xl text-white tabular-nums">{count}</span>
        )}
        <button
          type="button"
          onClick={() => setOpenCell(open ? null : key)}
          aria-expanded={open}
          className="font-accent text-[0.625rem] uppercase tracking-wider text-gray-400 hover:text-white underline cursor-pointer"
        >
          {open ? 'Hide' : 'Show'}
        </button>
      </>
    )
  }

  const renderPopular = (key) => {
    const { popular } = data.cells[key]
    if (!popular) {
      return <span className="font-sans text-[0.625rem] sm:text-xs text-gray-500">No correct answers yet</span>
    }
    return (
      <>
        <Battler battler={popular} />
        <span className="font-display text-sm text-white tabular-nums">{popular.percent}%</span>
      </>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <StatsGrid title="Possible answers" grid={grid} renderCell={renderAnswers} />
      <StatsGrid title="Most popular" grid={grid} renderCell={renderPopular} />
    </div>
  )
}
