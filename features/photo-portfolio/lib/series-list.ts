import type { SeriesAdminDraft } from "../data/admin";

export type SeriesStatusFilter = "all" | SeriesAdminDraft["status"];
export type SeriesSort = "custom" | "name-asc" | "name-desc" | "updated" | "status";

const names = new Intl.Collator("en-CA", { sensitivity: "base" });
const statusOrder = { published: 0, archived: 1, draft: 2 };

export function filterSeriesDrafts(
  drafts: SeriesAdminDraft[], search: string, status: SeriesStatusFilter, sort: SeriesSort,
) {
  const query = search.trim().toLowerCase();
  return drafts.filter((draft) => (status === "all" || draft.status === status)
    && (!query || draft.title.toLowerCase().includes(query)
      || draft.photoTitles.some((title) => title.toLowerCase().includes(query))))
    .sort((a, b) => {
      let comparison = 0;
      if (sort === "name-asc") comparison = names.compare(a.title, b.title);
      if (sort === "name-desc") comparison = names.compare(b.title, a.title);
      if (sort === "updated") comparison = Date.parse(b.updated_at) - Date.parse(a.updated_at);
      if (sort === "status") comparison = statusOrder[a.status] - statusOrder[b.status];
      return comparison || a.sort_order - b.sort_order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
}
