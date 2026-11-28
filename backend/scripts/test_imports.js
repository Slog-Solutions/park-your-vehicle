import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../');

dotenv.config({ path: path.join(backendDir, '.env') });

const testDirs = ['controllers', 'services', 'middlewares', 'jobs', 'workers', 'models', 'routes'];

let totalTested = 0;
let errors = 0;

for (const dir of testDirs) {
  const fullPath = path.join(backendDir, dir);
  if (!fs.existsSync(fullPath)) continue;
  const files = fs.readdirSync(fullPath).filter(f => f.endsWith('.js'));
  for (const file of files) {
    const filePath = path.join(fullPath, file);
    try {
      await import(`file://${filePath}`);
      totalTested++;
    } catch (err) {
      logger.error(`❌ Failed to import ${dir}/${file}:`, err.message);
      errors++;
    }
  }
}

logger.info(`\nImport test completed. Tested ${totalTested} files. Errors: ${errors}`);
if (errors > 0) process.exit(1);
