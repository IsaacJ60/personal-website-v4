"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { saveSeriesOrder } from "@/app/photo/admin/actions";
import type { SeriesAdminDraft } from "../data/admin";
import { filterSeriesDrafts, type SeriesSort, type SeriesStatusFilter } from "../lib/series-list";
import { useUnsavedChanges } from "../lib/use-unsaved-changes";
import styles from "../admin.module.css";

export default function SeriesAdminList({ drafts }: { drafts: SeriesAdminDraft[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SeriesStatusFilter>("all");
  const [sort, setSort] = useState<SeriesSort>("custom");
  const [savedOrder, setSavedOrder] = useState(() => drafts.map(({ id, sort_order }) => ({ id, sort_order })));
  const [ids, setIds] = useState(() => drafts.map((draft) => draft.id));
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = ids.some((id, index) => id !== savedOrder[index]?.id);
  const guardNavigation = useUnsavedChanges(dirty, pending);
  const region = useRef<HTMLDivElement>(null);
  const byId = new Map(drafts.map((draft) => [draft.id, draft]));
  const ordered = ids.flatMap((id, index) => {
    const draft = byId.get(id);
    return draft ? [{ ...draft, sort_order: index }] : [];
  });
  const matches = filterSeriesDrafts(ordered, search, status, sort);
  const changed = search !== "" || status !== "all" || sort !== "custom";
  const canReorder = sort === "custom" && search.trim() === "" && status === "all";

  useEffect(() => {
    if (region.current) region.current.scrollTop = 0;
  }, [search, status, sort]);

  // Cover the page heading and portfolio sidebar as well as the row links.
  // Next Link respects a prevented click before starting client navigation.
  useEffect(() => {
    if (!dirty && !pending) return;
    function guardClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")
        || link.getAttribute("href")?.startsWith("#")) return;
      guardNavigation(event);
    }
    document.addEventListener("click", guardClick, true);
    return () => document.removeEventListener("click", guardClick, true);
  }, [dirty, pending, guardNavigation]);

  function move(index: number, direction: -1 | 1) {
    if (!canReorder || pending || index + direction < 0 || index + direction >= ids.length) return;
    setNotice(null);
    setIds((current) => {
      const next = [...current];
      [next[index], next[index + direction]] = [next[index + direction], next[index]];
      return next;
    });
  }

  function save() {
    if (!dirty || pending) return;
    startTransition(async () => {
      try {
        const result = await saveSeriesOrder(ids, savedOrder);
        if (!result.ok) { setNotice({ text: result.message, error: true }); return; }
        setSavedOrder(ids.map((id, sort_order) => ({ id, sort_order })));
        setNotice({ text: "Series order saved." });
      } catch {
        setNotice({ text: "Couldn’t save the series order. Your changes are still here; please try again.", error: true });
      }
    });
  }

  function reset() {
    setSearch("");
    setStatus("all");
    setSort("custom");
  }

  return <div className={styles.seriesDiscovery}>
    <div className={styles.seriesToolbar}>
      <label className={styles.seriesSearch}>Search series or photo titles
        <input type="search" value={search} disabled={dirty || pending} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <label>Status
        <select value={status} disabled={dirty || pending} onChange={(event) => setStatus(event.target.value as SeriesStatusFilter)}>
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
          <option value="draft">Draft</option>
        </select>
      </label>
      <label>Sort by
        <select value={sort} disabled={dirty || pending} onChange={(event) => setSort(event.target.value as SeriesSort)}>
          <option value="custom">Custom order</option>
          <option value="name-asc">Name A–Z</option>
          <option value="name-desc">Name Z–A</option>
          <option value="updated">Recently updated</option>
          <option value="status">Status</option>
        </select>
      </label>
    </div>
    <div className={styles.seriesResults}>
      <p role="status">{matches.length} of {drafts.length} series</p>
      <button type="button" onClick={reset} disabled={!changed || dirty || pending}>Reset view</button>
    </div>
    <div className={styles.seriesOrderBar}>
      <span role={notice?.error ? "alert" : "status"}>{notice?.text || (dirty ? "Unsaved order changes" : !canReorder ? "Use Custom order, an empty search, and All statuses to reorder." : "Move series earlier or later to change their public order.")}</span>
      {dirty && <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={save} disabled={pending}>{pending ? "Saving…" : "Save order"}</button>
        <button type="button" disabled={pending} onClick={() => {
          setIds(savedOrder.map((row) => row.id));
          setNotice({ text: "Order changes cancelled." });
        }}>Cancel</button>
      </div>}
    </div>
    <div className={styles.seriesScroll} ref={region} role="region" aria-label="Series list" tabIndex={0}>
      {!drafts.length ? <p>Create a series to start arranging photographs.</p>
        : !matches.length ? <div>
          <p>No series match your search and status filter.</p>
          <button type="button" onClick={reset}>Clear filters</button>
        </div> : <ul className={styles.draftList}>
          {matches.map((draft, index) => <li key={draft.id} className={styles.seriesOrderRow}>
            <span className={styles.number} aria-label={`Position ${draft.sort_order + 1}`}>{draft.sort_order + 1}</span>
            <Link href={`/photo/admin/series/${draft.id}`}>
              <span className={styles.seriesTitle}>{draft.title}</span>
              <span className={styles.seriesListMeta}>
                {draft.status === "draft" ? <span className={styles.meta}>Draft · Private</span>
                  : <span className={styles.publicationBadge}>{draft.status === "archived" ? "Archived" : "Published"}</span>}
                <span className={styles.meta}>
                  {draft.photoCount} {draft.photoCount === 1 ? "photograph" : "photographs"}{draft.legacy_bundle_id ? " · Imported" : ""}
                  {draft.hasDraftEdits ? " · Draft edits" : ""}
                </span>
              </span>
            </Link>
            <div className={styles.seriesMoveControls}>
              <button type="button" aria-label={`Move ${draft.title} earlier`} disabled={!canReorder || pending || index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} aria-hidden="true" /></button>
              <button type="button" aria-label={`Move ${draft.title} later`} disabled={!canReorder || pending || index === matches.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} aria-hidden="true" /></button>
            </div>
          </li>)}
        </ul>}
    </div>
  </div>;
}
