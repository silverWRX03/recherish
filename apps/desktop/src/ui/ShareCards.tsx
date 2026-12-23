/**
 * The one thing Save & Share asks: what to make of the keepsake. Two cards, each with what it is for in
 * a few words.
 */
export function ShareCards({ onFolder }: { onFolder: () => void }) {
  return (
    <div className="share">
      <button type="button" className="share-card" disabled>
        <svg viewBox="0 0 120 76" aria-hidden="true">
          <rect x="17" y="7" width="86" height="52" rx="4" className="share-paper" />
          <path d="M23 53 45 31l15 13 12-10 25 19z" className="share-tone" />
          <circle cx="81" cy="22" r="5" className="share-tone" />
          <path d="M44 69h32M60 59v10" />
        </svg>
        <span className="share-name">TV video</span>
        <span className="share-words">Plays on a TV, phone or computer.</span>
        <span className="share-later">Not yet</span>
      </button>
      <button type="button" className="share-card" onClick={onFolder}>
        <svg viewBox="0 0 120 76" aria-hidden="true">
          <path d="M22 65V19a4 4 0 0 1 4-4h20l7 8h41a4 4 0 0 1 4 4v38" />
          <g transform="rotate(-6 60 30)">
            <rect x="35" y="7" width="50" height="40" className="share-paper" />
            <path d="M39 38V29l12-12 11 10 7-6 12 10v7z" className="share-tone" />
          </g>
          <path d="M15 38h90l-7 31H22z" className="share-paper" />
        </svg>
        <span className="share-name">Keepsake folder</span>
        <span className="share-words">Opens on a computer. The sharpest.</span>
      </button>
    </div>
  );
}
