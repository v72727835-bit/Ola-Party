import 'dotenv/config';
import { createApp } from './app.js';
import { openMongoStore } from './store.js';
import { gridFsGiftFileStore } from './gift-files.js';

const mongoUri = process.env.MONGODB_URI;
const store = mongoUri ? await openMongoStore(mongoUri, process.env.MONGODB_DB || 'partyapp') : null;
if (store) console.log(store.state ? 'Loaded state from MongoDB' : 'MongoDB is empty, seeding it');
else console.log('MONGODB_URI not set, storing data in the local JSON file');

const server = createApp(store ? { initialState: store.state, persist: store.schedule, onClose: store.close, giftFiles: gridFsGiftFileStore(store.db) } : {});
const port = Number(process.env.PORT || 4000);
server.http.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`Party API listening on ${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close().then(() => process.exit(0)));
