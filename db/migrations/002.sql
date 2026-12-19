-- The newest world per guest. Playback frames are transient.
CREATE TABLE IF NOT EXISTS luna_board(
  owner TEXT PRIMARY KEY REFERENCES wallet, round_id TEXT NOT NULL,
  metadata TEXT NOT NULL, world BLOB NOT NULL, frame TEXT NOT NULL,
  FOREIGN KEY(owner,round_id) REFERENCES round(owner,id)
) STRICT;
CREATE TABLE IF NOT EXISTS luna_play(
  round_id TEXT PRIMARY KEY REFERENCES round, lane INTEGER NOT NULL CHECK(lane BETWEEN -119 AND 119),
  events TEXT NOT NULL
) STRICT;
