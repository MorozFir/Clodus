import { archiveDatabase } from '../src/maintenance/archive.js';

archiveDatabase(new Date().toISOString().slice(0, 10));
