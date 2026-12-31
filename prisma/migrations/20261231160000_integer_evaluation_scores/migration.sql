DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "evaluation_scores" WHERE "score" <> trunc("score") OR "score" < 1 OR "score" > 5) THEN
    RAISE EXCEPTION 'Evaluation scores must be whole numbers from 1 to 5 before conversion';
  END IF;
END $$;
ALTER TABLE "evaluation_scores" ALTER COLUMN "score" TYPE SMALLINT USING "score"::SMALLINT;
ALTER TABLE "evaluation_scores" ADD CONSTRAINT "evaluation_scores_score_range" CHECK ("score" BETWEEN 1 AND 5);
