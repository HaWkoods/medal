CREATE TABLE IF NOT EXISTS wallet(
  owner TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0 CHECK(balance BETWEEN 0 AND 9007199254740991),
  version INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE IF NOT EXISTS round(
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES wallet, game TEXT NOT NULL, rules INTEGER NOT NULL,
  stake INTEGER NOT NULL CHECK(stake>0), prize INTEGER NOT NULL CHECK(prize>=0),
  status TEXT NOT NULL CHECK(status IN ('active','settled','refunded')),
  started TEXT NOT NULL, ended TEXT, UNIQUE(owner,id)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS single_active ON round(owner) WHERE status='active';
CREATE INDEX IF NOT EXISTS round_history ON round(owner,started);

CREATE TABLE IF NOT EXISTS ledger(
  owner TEXT NOT NULL REFERENCES wallet, seq INTEGER NOT NULL, cause TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('grant','stake','payout','refund','refill')),
  delta INTEGER NOT NULL, balance INTEGER NOT NULL CHECK(balance>=0),
  round_id TEXT, ts TEXT NOT NULL, PRIMARY KEY(owner,seq),
  FOREIGN KEY(owner,round_id) REFERENCES round(owner,id),
  CHECK((kind='stake' AND delta<0) OR (kind!='stake' AND delta>=0)),
  CHECK((kind IN ('stake','payout','refund'))=(round_id IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS once_grant ON ledger(owner) WHERE kind='grant';
CREATE UNIQUE INDEX IF NOT EXISTS once_stake ON ledger(round_id) WHERE kind='stake';
CREATE UNIQUE INDEX IF NOT EXISTS once_end ON ledger(round_id) WHERE kind IN ('payout','refund');
CREATE TRIGGER IF NOT EXISTS immutable_update BEFORE UPDATE ON ledger
BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER IF NOT EXISTS immutable_delete BEFORE DELETE ON ledger
BEGIN SELECT RAISE(ABORT,'immutable'); END;

CREATE TABLE IF NOT EXISTS request(
  owner TEXT NOT NULL REFERENCES wallet, id TEXT NOT NULL, payload TEXT NOT NULL,
  receipt TEXT NOT NULL, PRIMARY KEY(owner,id)
) STRICT;
