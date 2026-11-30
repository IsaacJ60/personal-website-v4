-- PostgREST retries 40001 as a transient serialization failure. A stale UI
-- snapshot is a permanent conflict and must return to the caller as HTTP 409.
DO $$ DECLARE definition text; marker text := 'USING ERRCODE=''40001'''; BEGIN
  definition := pg_get_functiondef('public.photo_v3_reorder_series(uuid[],uuid[],integer[])'::regprocedure);
  IF position(marker IN definition)=0 THEN
    RAISE EXCEPTION 'Expected series reorder conflict check';
  END IF;
  EXECUTE replace(definition,marker,'USING ERRCODE=''PT409''');
END $$;
