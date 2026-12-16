# Photography Projects and ColorSpace

Add **Projects** to IJ.PRIME’s photography navigation between **Archive** and **About / Contact**. At `/photo/projects`, introduce **ColorSpace** as the suite and give each tool its own section. ColorLab leads with something visitors can see and use today. ColorPlan follows with a concrete idea for what the suite could help them do before a shoot.

## Page layout and copy

Open with the existing **Projects** page heading, followed by **ColorSpace** and a short introduction.

> Tools for photographers and creatives, from planning the light to comparing the final edit.

| Project | Status | Suggested copy | Visual and action |
| --- | --- | --- | --- |
| **ColorLab** | **Version 0.1.0.dev0 · 74.7 MB** | A desktop companion for photo comparison and color grading. Put two edits side by side or use a wipe to compare them, then inspect their palettes and histograms to see what changed. | Use a single screenshot of the released app showing the comparison workspace, with a full-size view link. Add **Download for Windows** once the ZIP is publicly accessible. |
| **ColorPlan** | **In development** | Upcoming mobile app to scout and browse viewpoints, forecast weather conditions, and plan around lighting conditions. | Use a compact text teaser. |

Use **ColorPlan** as the public name and **LUMEN** as the working name in project notes. Keep the teaser concise and expand on specific features when there's a prototype worth showing.

## Visual direction

Use the portfolio’s existing type, light and dark themes, spacing, and link treatment. Give the page the feel of an editorial spread, with a wide visual and a compact column of copy for the featured project, then a quieter section for ColorPlan. Stack text and images on small screens, keeping each project’s name and status above its visual. Use stills for the first version. A portfolio detail such as the palette or the wipe divider can come through in the ColorLab screenshot itself.

In the ColorLab screenshot, choose a photo pair where the grade is easy to read at normal display size. Keep the crop and framing identical. Use a release-build screenshot with legible controls and no local file paths. Give each image descriptive alt text and a caption only when it adds context.

## ColorLab download

The initial Windows ZIP is hosted in the dedicated `colorspace-downloads` R2 bucket at `https://downloads.isaacjiang.ca/colorlab/0.1.0.dev0/ColorLab-0.1.0.dev0-windows-x64.zip`. The owner confirmed that the public link works. Use this versioned URL on the Projects page.

The ColorLab GitHub repository is private, and the portable workflow documents signed-in, time-limited Actions artifacts. Keep the Projects page independent of that download path. For public distribution, host the approved ZIP at a stable, versioned public URL, such as a dedicated downloads path on the existing media host if it is configured for public binaries. Confirm the exact release version and features from the approved package. Test the URL signed out and check that the downloaded ZIP extracts and launches on Windows.

Place **Windows 10/11 x64 · Portable ZIP** next to the link. Keep the launch instructions to one line beneath it. Extract the ZIP and open `ColorLab.exe` inside the extracted `ColorLab` folder. If public distribution is pending, publish the showcase with the release status and leave the download link out until the file is available.

## Implementation

1. Add `app/photo/projects/page.tsx` inside the existing portfolio layout. Reuse `PortfolioPageHeader`, add `portfolioMetadata`, and include `/photo/projects` in the portfolio sitemap. Keep the two entries in code for this first version.
2. Add Projects to the shared desktop sidebar and mobile menu. Update the shared skip-link label to **Skip to content** so it fits the portfolio’s photo and text pages.
3. Style the featured project and teaser using the portfolio theme variables. Store optimized project stills under `public/images/`, which the current Next.js image configuration already supports. Give the sections stable `#colorlab` and `#colorplan` anchors for direct links.
4. Check desktop and narrow mobile layouts in both themes, keyboard navigation and active menu states, direct links, and signed-out download behavior. Run targeted lint and typecheck when implementation lands.

## After the first version

Add a ColorLab detail page when it has enough material for a walkthrough and release notes. A keyboard-accessible wipe demo could make sense there once a strong before-and-after pair is in place. Expand the ColorPlan section when the first light-and-shadow prototype can show how a location changes over time.
