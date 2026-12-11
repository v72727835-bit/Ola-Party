import { MongoClient, type AnyBulkWriteOperation, type Db } from 'mongodb';

type Row = Record<string, any>;

/**
 * Persists the API's in-memory state to MongoDB.
 *
 * Every top-level array whose items all carry a unique `id` (or `hash`, for
 * sessions) becomes its own collection with one document per item. Anything
 * else (counters, settings, arrays of plain values) is kept as one document in
 * the `meta` collection. Saves are batched: `schedule()` marks the state dirty
 * and a flush a moment later writes only the documents that changed.
 */
export type MongoStore = {
  state: Row | null;
  schedule: (state: Row) => void;
  flush: () => Promise<void>;
  close: () => Promise<void>;
  /** The database, for data kept outside the state document (uploaded gift files). */
  db: Db;
};

const META = 'meta';
const MANIFEST = '_manifest';
const FLUSH_DELAY_MS = 200;
const RETRY_DELAY_MS = 5000;

const rowKey = (row: unknown): string | null => {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const r = row as Row;
  if (typeof r.id === 'string' && r.id) return r.id;
  if (typeof r.hash === 'string' && r.hash) return r.hash;
  return null;
};

/** Returns item keys when the array can be stored one document per item. */
const keysOf = (list: unknown[]): string[] | null => {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const k = rowKey(item);
    if (!k || seen.has(k)) return null;
    seen.add(k);
    keys.push(k);
  }
  return keys;
};

const COLLECTION_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

export async function openMongoStore(uri: string, dbName = 'partyapp'): Promise<MongoStore> {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000, appName: 'party-api' });
  await client.connect();
  const db: Db = client.db(dbName);
  await db.command({ ping: 1 });

  // What is in the database right now: collection -> (doc key -> serialized row).
  const written = new Map<string, Map<string, string>>();
  const writtenMeta = new Map<string, string>();
  let rowCollections: string[] = [];

  const state = await load();

  async function load(): Promise<Row | null> {
    const manifest = await db.collection<Row>(META).findOne({ _id: MANIFEST as any });
    if (!manifest) return null;
    const out: Row = {};
    rowCollections = manifest.rowCollections || [];
    for (const name of rowCollections) {
      const docs = await db.collection<Row>(name).find({}).sort({ _order: 1 }).toArray();
      const seen = new Map<string, string>();
      out[name] = docs.map(({ _id, _order, ...row }, i) => { seen.set(String(_id), JSON.stringify(row) + '#' + i); return row; });
      written.set(name, seen);
    }
    for (const doc of await db.collection<Row>(META).find({ _id: { $ne: MANIFEST as any } }).toArray()) {
      out[String(doc._id)] = doc.value;
      writtenMeta.set(String(doc._id), JSON.stringify(doc.value));
    }
    return out;
  }

  let pending: Row | null = null;
  let timer: NodeJS.Timeout | null = null;
  let running: Promise<void> = Promise.resolve();

  async function write(snapshot: Row) {
    const nextRows: string[] = [];
    for (const [name, value] of Object.entries(snapshot)) {
      if (value === undefined) continue;
      const keys = Array.isArray(value) && COLLECTION_NAME.test(name) && name !== META ? keysOf(value) : null;
      if (keys) {
        nextRows.push(name);
        const before = written.get(name) || new Map<string, string>();
        const after = new Map<string, string>();
        const ops: AnyBulkWriteOperation<Row>[] = [];
        (value as Row[]).forEach((row, i) => {
          // The position is stored as _order so lists load back in the same order.
          const json = JSON.stringify(row);
          after.set(keys[i], json + '#' + i);
          if (before.get(keys[i]) !== json + '#' + i) {
            ops.push({ replaceOne: { filter: { _id: keys[i] as any }, replacement: { ...JSON.parse(json), _order: i }, upsert: true } });
          }
        });
        for (const key of before.keys()) if (!after.has(key)) ops.push({ deleteOne: { filter: { _id: key as any } } });
        if (ops.length) await db.collection<Row>(name).bulkWrite(ops, { ordered: false });
        written.set(name, after);
        if (writtenMeta.has(name)) { await db.collection<Row>(META).deleteOne({ _id: name as any }); writtenMeta.delete(name); }
      } else {
        const json = JSON.stringify(value);
        if (writtenMeta.get(name) !== json) {
          await db.collection<Row>(META).replaceOne({ _id: name as any }, { value: JSON.parse(json) }, { upsert: true });
          writtenMeta.set(name, json);
        }
        if (written.has(name)) { await db.collection(name).deleteMany({}); written.delete(name); }
      }
    }
    for (const name of [...written.keys()]) if (!(name in snapshot)) { await db.collection(name).deleteMany({}); written.delete(name); }
    for (const name of [...writtenMeta.keys()]) if (!(name in snapshot)) { await db.collection(META).deleteOne({ _id: name as any }); writtenMeta.delete(name); }
    if (nextRows.join() !== rowCollections.join()) {
      await db.collection<Row>(META).replaceOne({ _id: MANIFEST as any }, { rowCollections: nextRows, updatedAt: new Date() }, { upsert: true });
      rowCollections = nextRows;
    }
  }

  const flush = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    const snapshot = pending;
    pending = null;
    if (snapshot) {
      // Serialize now so later in-memory changes wait for the next flush.
      const frozen = JSON.parse(JSON.stringify(snapshot));
      running = running.then(() => write(frozen)).catch(err => {
        console.error('MongoDB save failed, retrying in 5s', err);
        pending ??= snapshot;
        if (!timer) timer = setTimeout(() => { timer = null; void flush(); }, RETRY_DELAY_MS);
      });
    }
    return running;
  };

  const schedule = (s: Row) => {
    pending = s;
    if (!timer) timer = setTimeout(() => { timer = null; void flush(); }, FLUSH_DELAY_MS);
  };

  return {
    state,
    db,
    schedule,
    flush: async () => { await flush(); await running; },
    close: async () => { await flush(); await running; await client.close(); },
  };
}
