import Link from "next/link";
import SeriesAdminList from "@/features/photo-portfolio/components/SeriesAdminList";
import { getSeriesDrafts } from "@/features/photo-portfolio/data/admin";
import { adminPhotosPath } from "@/features/photo-portfolio/lib/admin-photos";
import styles from "@/features/photo-portfolio/admin.module.css";

const seriesPath = "/photo/admin/series";

export default async function SeriesDraftsPage() {
  const drafts = await getSeriesDrafts();

  return <section className={`${styles.editor} ${styles.seriesManager}`} data-series-manager>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>Portfolio admin</p><h1>Series</h1></div>
      <Link className={styles.actionLink} href={`${seriesPath}/new`}>New series</Link>
    </header>
    <div className={styles.draftBar}>
      <Link className={styles.textLink} href="/photo/admin">← Selected Work editor</Link>
      <Link className={styles.textLink} href={adminPhotosPath}>Manage photos</Link>
    </div>
    <SeriesAdminList drafts={drafts} />
  </section>;
}
