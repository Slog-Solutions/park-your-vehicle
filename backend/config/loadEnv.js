// Side-effect import that loads .env (replaces `import 'dotenv/config'`, which cannot be silenced).
// dotenv >= 17 prints an "injected env" banner on every load unless `quiet` is set.
import dotenv from 'dotenv';

dotenv.config({ quiet: true });
