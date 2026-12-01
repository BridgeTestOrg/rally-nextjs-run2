import Image from "next/image";
import { content } from "@/lib/content";
import icon from "./conditions-unavailable.svg";
import styles from "./live.module.css";

/**
 * The single notice shown when no city has conditions (comp 07). It is a
 * short box; it does not keep the card grid's height. The section's polite
 * live region announces it, so it adds no alert role of its own.
 */
export function Notice() {
  const { live } = content;
  return (
    <div className={styles.notice} data-live-notice="">
      <Image src={icon} alt="" width={28} height={28} className={styles.noticeIcon} />
      <div>
        <p className={styles.noticeTitle}>{live.allUnavailableTitle}</p>
        <p className={styles.noticeBody}>{live.allUnavailableBody}</p>
      </div>
    </div>
  );
}
