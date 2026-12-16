import Image from "next/image";
import PortfolioPageHeader from "@/features/photo-portfolio/components/PortfolioPageHeader";
import { portfolioMetadata } from "@/features/photo-portfolio/lib/metadata";
import workspace from "@/public/images/projects/colorlab-workspace.webp";
import styles from "./projects.module.css";

const introduction = "Tools for photographers and creatives, from planning the light to comparing the final edit.";
const colorLabDownloadUrl = "https://downloads.isaacjiang.ca/colorlab/0.1.0.dev0/ColorLab-0.1.0.dev0-windows-x64.zip";

export const metadata = portfolioMetadata("Projects", introduction, "/photo/projects");

export default function ProjectsPage() {
  return (
    <section className={styles.projects} aria-labelledby="projects-title">
      <PortfolioPageHeader id="projects-title" title="Projects" />
      <header className={styles.intro}>
        <h2>ColorSpace</h2>
        <p>{introduction}</p>
        <nav className={styles.jumpLinks} aria-label="ColorSpace projects">
          <a href="#colorlab">ColorLab</a>
          <a href="#colorplan">ColorPlan</a>
        </nav>
      </header>

      <section id="colorlab" className={styles.project} aria-labelledby="colorlab-title" tabIndex={-1}>
        <div className={styles.projectCopy}>
          <h3 id="colorlab-title">ColorLab</h3>
          <p className={styles.status}>Version 0.1.0.dev0 · 74.7 MB</p>
          <p>A desktop companion for photo comparison and color grading.</p>
          <p>View two edits side by side or drag a wipe across them to see where they differ. Compare their palettes and histograms to see how the grade shifts color and tone.</p>
          <div className={styles.download}>
            <a className={styles.downloadLink} href={colorLabDownloadUrl}>Download for Windows</a>
            <p>Windows 10/11 x64 · Portable ZIP</p>
            <p>Extract the ZIP and open ColorLab.exe in the ColorLab folder.</p>
          </div>
        </div>
        <figure className={styles.workspace}>
          <Image src={workspace} sizes="(max-width: 760px) 94vw, (max-width: 1500px) 57vw, 800px" alt="ColorLab’s Windows comparison workspace showing the same photo across the wipe divider, with RGB histograms and palette swatches in the inspector" />
          <figcaption>
            Wipe comparison with the Analysis inspector open.{" "}
            <a href="/images/projects/colorlab-workspace.webp">View full-size screenshot</a>
          </figcaption>
        </figure>
      </section>

      <section id="colorplan" className={`${styles.project} ${styles.teaser}`} aria-labelledby="colorplan-title" tabIndex={-1}>
        <div className={styles.projectCopy}>
          <h3 id="colorplan-title">ColorPlan</h3>
          <p className={styles.status}>In development</p>
          <p>Upcoming mobile app to scout and browse viewpoints, forecast weather conditions, and plan around lighting conditions.</p>
        </div>
      </section>
    </section>
  );
}
