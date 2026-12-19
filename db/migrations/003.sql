-- Keep the saved 90-disc machine intact, even when first trying the denser layout.
CREATE TABLE IF NOT EXISTS luna_dense(
  owner TEXT PRIMARY KEY REFERENCES wallet, round_id TEXT NOT NULL,
  metadata TEXT NOT NULL, world BLOB NOT NULL, frame TEXT NOT NULL,
  FOREIGN KEY(owner,round_id) REFERENCES round(owner,id)
) STRICT;
