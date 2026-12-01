import styles from "./live.module.css";

const CITIES = ["CO", "CA", "NJ"] as const;
const STATS = ["temp", "wind", "rain"] as const;

/**
 * Three placeholder cards with the same grid, box and minimum height as the
 * resolved cards. Every shape is decorative; the loading text is rendered by
 * `LiveSection` outside this busy subtree so it is announced.
 */
export function LiveSkeleton() {
  return (
    <div className={styles.grid} aria-busy="true" data-live-skeleton="">
      {CITIES.map((city) => (
        <div key={city} className={styles.card} aria-hidden="true">
          <span className={`${styles.block} ${styles.blockCity}`} data-shimmer="" />
          <span className={`${styles.block} ${styles.blockTime}`} />
          <span className={`${styles.block} ${styles.blockBadge}`} />
          <hr className={styles.divider} />
          <span className={styles.skeletonStats}>
            {STATS.map((stat) => (
              <span key={stat}>
                <span className={`${styles.block} ${styles.blockValue}`} />
                <span className={`${styles.block} ${styles.blockLabel}`} />
              </span>
            ))}
          </span>
          <span className={`${styles.block} ${styles.blockNext}`} />
        </div>
      ))}
    </div>
  );
}
