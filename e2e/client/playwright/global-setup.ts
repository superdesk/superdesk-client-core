import * as fs from 'fs';
import * as path from 'path';

/**
 * Browser profiles the fixtures in ./fixtures.ts reuse across tests, one per parallel worker.
 * Kept under the git-ignored .cache directory.
 */
export const BROWSER_PROFILES_DIR = path.join(__dirname, '.cache', 'browser-profiles');

/**
 * Starts every run with empty profiles, so a rebuilt client is never served from the HTTP cache
 * of an earlier run. A profile is not wiped when a worker restarts within a run, which is what
 * keeps the cache warm after a failed test.
 */
export default function globalSetup(): void {
    fs.rmSync(BROWSER_PROFILES_DIR, {recursive: true, force: true});
}
