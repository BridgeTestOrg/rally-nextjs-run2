import "./live.module.css";

const CITIES = ["CO", "CA", "NJ"] as const;
const STATS = ["temp", "wind", "rain"] as const;

/**
 * Three placeholder cards with the same grid, box and minimum height as the
 * resolved cards. Every shape is decorative; the loading text is rendered by
 * `LiveSection` outside this busy subtree so it is announced.
 */
export function LiveSkeleton() {
  return (
    <div className="live-grid" aria-busy="true" data-live-skeleton="">
      {CITIES.map((city) => (
        <div key={city} className="live-card" aria-hidden="true">
          <span className="live-block live-block-city" data-shimmer="" />
          <span className="live-block live-block-time" />
          <span className="live-block live-block-badge" />
          <hr className="live-divider" />
          <span className="live-skeleton-stats">
            {STATS.map((stat) => (
              <span key={stat}>
                <span className="live-block live-block-value" />
                <span className="live-block live-block-label" />
              </span>
            ))}
          </span>
          <span className="live-block live-block-next" />
        </div>
      ))}
    </div>
  );
}
