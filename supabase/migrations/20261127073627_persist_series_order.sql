BEGIN;
SELECT pg_advisory_xact_lock(306260,3);
LOCK TABLE public.photo_v3_collections, public.photo_v3_publications IN SHARE ROW EXCLUSIVE MODE;

-- Only a rank change may bypass the content revision clock. Explicit revision
-- touches (including sequence edits) and all other collection changes still tick.
CREATE FUNCTION photo_v3_private.set_collection_updated_at() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$ BEGIN
  IF NEW.sort_order IS DISTINCT FROM OLD.sort_order
    AND (to_jsonb(NEW)-'sort_order') = (to_jsonb(OLD)-'sort_order') THEN
    RETURN NEW;
  END IF;
  NEW.updated_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION photo_v3_private.set_collection_updated_at() FROM PUBLIC,anon,authenticated;
DROP TRIGGER photo_v3_collections_updated_at ON public.photo_v3_collections;
CREATE TRIGGER photo_v3_collections_updated_at BEFORE UPDATE ON public.photo_v3_collections
  FOR EACH ROW EXECUTE FUNCTION photo_v3_private.set_collection_updated_at();

-- Preserve the live order (including inactive snapshots); append drafts that
-- have never had a snapshot by creation time and ID. No visibility is changed.
WITH ranks AS (
  SELECT d.id,(row_number() OVER (ORDER BY p.live_id IS NULL,l.sort_order,l.id,d.created_at,d.id)-1)::int AS rank
  FROM public.photo_v3_collections d
  LEFT JOIN public.photo_v3_publications p ON p.draft_id=d.id
  LEFT JOIN public.photo_v3_collections l ON l.id=p.live_id
  WHERE d.kind='series' AND NOT d.is_public_copy
)
UPDATE public.photo_v3_collections d SET sort_order=r.rank FROM ranks r
  WHERE d.id=r.id AND d.sort_order IS DISTINCT FROM r.rank;
UPDATE public.photo_v3_collections l SET sort_order=d.sort_order
  FROM public.photo_v3_publications p JOIN public.photo_v3_collections d ON d.id=p.draft_id
  WHERE l.id=p.live_id AND d.kind='series' AND l.sort_order IS DISTINCT FROM d.sort_order;

-- The existing BEFORE STATEMENT trigger acquires the catalog lock before this
-- row trigger reads the tail. Live snapshot inserts retain their copied rank.
CREATE FUNCTION photo_v3_private.append_series_order() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$ BEGIN
  IF NEW.kind='series' AND NOT NEW.is_public_copy THEN
    SELECT coalesce(max(sort_order)+1,0) INTO NEW.sort_order
      FROM public.photo_v3_collections WHERE kind='series' AND NOT is_public_copy;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION photo_v3_private.append_series_order() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER append_series_order BEFORE INSERT ON public.photo_v3_collections
  FOR EACH ROW EXECUTE FUNCTION photo_v3_private.append_series_order();

DO $$ DECLARE predicate text; BEGIN
  SELECT qual INTO STRICT predicate FROM pg_catalog.pg_policies
    WHERE schemaname='public' AND tablename='photo_v3_collections'
      AND policyname='Content admin can manage photo_v3_collections'
      AND cmd='ALL' AND roles=ARRAY['authenticated']::name[];
  IF predicate IS NULL OR predicate !~ 'auth\.uid\('
    OR predicate !~ '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}' OR predicate ~* '\m(true|or)\M' THEN
    RAISE EXCEPTION 'Expected verified admin policy';
  END IF;
  EXECUTE format($def$
    CREATE FUNCTION public.photo_v3_reorder_series(
      p_series_ids uuid[],p_original_ids uuid[],p_original_ranks integer[]
    ) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $body$
    BEGIN
      IF NOT coalesce((%s),false) THEN
        RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501';
      END IF;
      PERFORM pg_advisory_xact_lock(306260,3);
      IF p_series_ids IS NULL OR p_original_ids IS NULL OR p_original_ranks IS NULL
        OR cardinality(p_series_ids)<>cardinality(p_original_ids)
        OR cardinality(p_original_ids)<>cardinality(p_original_ranks)
        OR coalesce(array_ndims(p_series_ids),1)<>1
        OR coalesce(array_ndims(p_original_ids),1)<>1
        OR coalesce(array_ndims(p_original_ranks),1)<>1
        OR EXISTS(SELECT 1 FROM unnest(p_series_ids) x(id) WHERE id IS NULL)
        OR EXISTS(SELECT 1 FROM unnest(p_original_ids) x(id) WHERE id IS NULL)
        OR EXISTS(SELECT 1 FROM unnest(p_original_ranks) x(rank) WHERE rank IS NULL OR rank<0)
        OR (SELECT count(DISTINCT id) FROM unnest(p_series_ids) x(id))<>cardinality(p_series_ids)
        OR (SELECT count(DISTINCT id) FROM unnest(p_original_ids) x(id))<>cardinality(p_original_ids)
        OR EXISTS(SELECT 1 FROM unnest(p_series_ids) x(id) WHERE NOT(id=ANY(p_original_ids))) THEN
        RAISE EXCEPTION 'Invalid complete series order' USING ERRCODE='22023';
      END IF;
      -- Compare sets and original ranks after acquiring the shared writer lock.
      IF EXISTS(
        SELECT 1 FROM (SELECT id,sort_order FROM public.photo_v3_collections
          WHERE kind='series' AND NOT is_public_copy) c
        FULL JOIN unnest(p_original_ids,p_original_ranks) o(id,rank) ON c.id=o.id
        WHERE c.id IS NULL OR o.id IS NULL OR c.sort_order IS DISTINCT FROM o.rank
      ) THEN
        RAISE EXCEPTION 'Series order or list changed; reload before saving' USING ERRCODE='40001';
      END IF;
      WITH ranks AS (SELECT id,(position-1)::int AS rank
        FROM unnest(p_series_ids) WITH ORDINALITY x(id,position)), targets AS (
        SELECT id,rank FROM ranks
        UNION ALL SELECT p.live_id,r.rank FROM ranks r
          JOIN public.photo_v3_publications p ON p.draft_id=r.id
      )
      UPDATE public.photo_v3_collections c SET sort_order=t.rank FROM targets t
        WHERE c.id=t.id AND c.sort_order IS DISTINCT FROM t.rank;
    END $body$;
  $def$,predicate);
END $$;
REVOKE ALL ON FUNCTION public.photo_v3_reorder_series(uuid[],uuid[],integer[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.photo_v3_reorder_series(uuid[],uuid[],integer[]) TO authenticated;
COMMIT;
