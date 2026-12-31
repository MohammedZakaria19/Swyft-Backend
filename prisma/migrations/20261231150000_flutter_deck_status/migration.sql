CREATE TYPE "deck_status" AS ENUM ('on_deck', 'off_deck');
ALTER TABLE "swimmer_groups" ADD COLUMN "deck_status" "deck_status";
