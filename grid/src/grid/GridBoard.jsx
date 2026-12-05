import React from "react";
import logo from "../assets/logo.png";
import GridCell from './GridCell'
import { useGame } from "../GameContext/GameContext";

const headerClass =
  "bg-surface-card rounded-md p-1 sm:p-2 flex items-center justify-center text-center border border-border-glass";
const headerTextClass =
  "font-display text-[0.625rem] sm:text-sm md:text-base uppercase tracking-wide leading-tight text-white break-words hyphens-auto min-w-0";

export default function GridBoard(){
  const { grid, gameState } = useGame();

  // gameState is null until loading finishes; a missing grid after that means the fetch failed.
  if (!grid) {
    return (
      <p className="font-accent text-sm text-gray-400 text-center py-8">
        {gameState === null ? "Loading grid…" : "Today's grid isn't available. Try again later."}
      </p>
    );
  }

  // Row headers get their own column; only the playable cells stay square.
  const columns = `minmax(3.75rem, 0.7fr) repeat(${grid.colCategories.length}, minmax(0, 1fr))`;

  return(
    <article
      style={{ gridTemplateColumns: columns }}
      className="grid gap-1.5 sm:gap-3 w-full animate-fade-in"
    >
      <div className="bg-surface-card rounded-md flex items-center justify-center p-2 border border-border-glass">
        <img src={logo} alt="" className="w-full max-h-16 sm:max-h-24 object-contain opacity-80" />
      </div>

      {grid.colCategories.map((col) => (
        <div key={col.id} className={`${headerClass} min-h-20`}>
          <p className={headerTextClass}>{col.displayName ?? col.name}</p>
        </div>
      ))}

      {grid.rowCategories.map((row) => (
        <React.Fragment key={row.id}>
          <div className={headerClass}>
            <p className={headerTextClass}>{row.displayName ?? row.name}</p>
          </div>
          {grid.colCategories.map((col) => (
            <GridCell key={`${row.id}x${col.id}`} rowCategoryId={row.id} colCategoryId={col.id} />
          ))}
        </React.Fragment>
      ))}
    </article>
  )
}
