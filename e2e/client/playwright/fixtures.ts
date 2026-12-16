import * as fs from 'fs';
import * as path from 'path';
import {isDeepStrictEqual} from 'util';
import type {EventEmitter} from 'events';
import {
    test as base,
    type BrowserContext,
    type BrowserContextOptions,
    type BrowserType,
    type Fixtures,
    type Page,
    type PlaywrightTestArgs,
    type PlaywrightTestOptions,
    type PlaywrightWorkerArgs,
    type PlaywrightWorkerOptions,
} from '@playwright/test';
import {BROWSER_PROFILES_DIR} from './global-setup';

export * from '@playwright/test';

/**
 * Specs import `test` from here instead of '@playwright/test'. Each worker keeps one Chromium
 * profile on disk for the whole run and every test gets a clean context on top of it, so the
 * app bundle is compiled once per worker instead of once per test (an incognito context never
 * keeps V8's code cache). See "Shared browser profile" in e2e/WRITING_TESTS.md.
 *
 * E2E_FRESH_CONTEXT=1 turns this off and every test gets Playwright's own fresh context. The
 * VS Code extension's reuse mode gets the same, since it manages the context itself.
 */
const FRESH_CONTEXT_ONLY = process.env.E2E_FRESH_CONTEXT === '1' || process.env.PW_TEST_REUSE_CONTEXT != null;

/**
 * The context options a test can set with `test.use`, with the defaults @playwright/test falls
 * back to when neither the option nor `contextOptions` sets them.
 */
const CONTEXT_OPTION_DEFAULTS: {[key in keyof BrowserContextOptions]: unknown} = {
    acceptDownloads: true,
    baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL,
    bypassCSP: false,
    clientCertificates: undefined,
    colorScheme: 'light',
    deviceScaleFactor: undefined,
    extraHTTPHeaders: undefined,
    geolocation: undefined,
    hasTouch: false,
    httpCredentials: undefined,
    ignoreHTTPSErrors: false,
    isMobile: false,
    javaScriptEnabled: true,
    locale: 'en-US',
    offline: false,
    permissions: undefined,
    proxy: undefined,
    serviceWorkers: 'allow',
    timezoneId: undefined,
    userAgent: undefined,
    viewport: {width: 1280, height: 720},
};

/**
 * Context-wide state a test can change but cannot undo through the public API. A test that
 * calls one of these gets the shared context closed after it, so the change does not reach the
 * next test, which relaunches on the same profile and keeps the cache. `page.clock` is the
 * context's clock, so it is covered too.
 */
const IRREVERSIBLE_CONTEXT_METHODS = [
    'addInitScript',
    'exposeBinding',
    'exposeFunction',
    'grantPermissions',
    'routeFromHAR',
    'routeWebSocket',
    'setDefaultNavigationTimeout',
    'setDefaultTimeout',
    'setExtraHTTPHeaders',
    'setGeolocation',
    'setHTTPCredentials',
    'setOffline',
];
const CLOCK_METHODS = ['install', 'fastForward', 'pauseAt', 'resume', 'runFor', 'setFixedTime', 'setSystemTime'];

type StorageStateObject = Exclude<BrowserContextOptions['storageState'], string | undefined>;
type PersistentContextLaunchOptions = NonNullable<Parameters<BrowserType['launchPersistentContext']>[1]>;
type Listeners = Map<string | symbol, Array<unknown>>;

/**
 * Resolves context options the way the option fixtures of @playwright/test do, from either a
 * project's `use` block or the values a test resolved. `storageState` is left out: it is applied
 * per test.
 */
function resolveContextOptions(use: Partial<PlaywrightTestOptions>): BrowserContextOptions {
    const source = use as {[key: string]: unknown};
    const contextOptions = (use.contextOptions ?? {}) as {[key: string]: unknown};
    const resolved: {[key: string]: unknown} = {...contextOptions};

    for (const [key, fallback] of Object.entries(CONTEXT_OPTION_DEFAULTS)) {
        if (source[key] !== undefined) {
            resolved[key] = source[key];
        } else {
            resolved[key] = contextOptions[key] !== undefined ? contextOptions[key] : fallback;
        }
    }

    delete resolved.storageState;

    return resolved as BrowserContextOptions;
}

function callBeforeEachCall(target: object, methodNames: Array<string>, callback: () => void): void {
    const methods = target as {[name: string]: unknown};

    for (const name of methodNames) {
        const original = methods[name];

        if (typeof original === 'function') {
            methods[name] = function callThrough(...args: Array<unknown>) {
                callback();

                return original.apply(target, args);
            };
        }
    }
}

async function closePages(context: BrowserContext): Promise<void> {
    await Promise.all(context.pages().map((page) => page.close()));
}

function snapshotListeners(context: BrowserContext): Listeners {
    const emitter = context as unknown as EventEmitter;

    return new Map(emitter.eventNames().map((name) => [name, emitter.rawListeners(name)]));
}

function removeListenersAddedSince(context: BrowserContext, before: Listeners): void {
    const emitter = context as unknown as EventEmitter;

    for (const name of emitter.eventNames()) {
        const existing = before.get(name) ?? [];

        for (const listener of emitter.rawListeners(name)) {
            if (!existing.includes(listener)) {
                emitter.removeListener(name, listener as (...args: Array<unknown>) => void);
            }
        }
    }
}

function loadStorageState(storageState: BrowserContextOptions['storageState']): StorageStateObject {
    if (storageState == null) {
        return {cookies: [], origins: []};
    }

    if (typeof storageState === 'string') {
        return JSON.parse(fs.readFileSync(storageState, 'utf-8'));
    }

    return storageState;
}

/**
 * `setStorageState` resets only the origins the context visited since it was launched. A worker
 * restarted after a failure launches on a profile that still holds the previous worker's
 * localStorage, so the app origin is always listed, with no entries if the state has none.
 */
function withAppOrigin(state: StorageStateObject, appOrigin: string | null): StorageStateObject {
    if (appOrigin == null || state.origins.some(({origin}) => origin === appOrigin)) {
        return state;
    }

    return {...state, origins: [...state.origins, {origin: appOrigin, localStorage: []}]};
}

/**
 * Clears what `setStorageState` leaves behind: it unregisters service workers but keeps
 * CacheStorage. Nothing in this CDP call touches the HTTP cache.
 */
async function clearCacheStorage(page: Page, origin: string): Promise<void> {
    const session = await page.context().newCDPSession(page);

    await session.send('Storage.clearDataForOrigin', {origin, storageTypes: 'cache_storage'});
    await session.detach();
}

class PersistentContextPool {
    readonly baseline: BrowserContextOptions;
    readonly enabled: boolean;
    private readonly browserType: BrowserType;
    private readonly userDataDir: string;
    private context: BrowserContext | null = null;
    private dirty = false;

    constructor(browserType: BrowserType, userDataDir: string, baseline: BrowserContextOptions, enabled: boolean) {
        this.browserType = browserType;
        this.userDataDir = userDataDir;
        this.baseline = baseline;
        this.enabled = enabled;
    }

    get appOrigin(): string | null {
        return this.baseline.baseURL == null ? null : new URL(this.baseline.baseURL).origin;
    }

    async acquire(): Promise<BrowserContext> {
        if (this.context == null) {
            this.context = await this.launch();
        }

        return this.context;
    }

    async release(): Promise<void> {
        if (this.dirty) {
            await this.close('The test changed context-wide state.');
        }
    }

    async close(reason: string): Promise<void> {
        const context = this.context;

        this.context = null;
        this.dirty = false;
        await context?.close({reason});
    }

    private async launch(): Promise<BrowserContext> {
        // Playwright Test fills any option missing here from the test that triggers the launch,
        // its storageState included, so every key is passed, even when undefined. Launch args
        // and headless come from the worker's launch options, which Playwright merges in.
        const options: PersistentContextLaunchOptions = {...this.baseline};

        Object.assign(options, {storageState: undefined});

        const context = await this.browserType.launchPersistentContext(this.userDataDir, options);

        context.on('close', () => this.forget(context));
        callBeforeEachCall(context, IRREVERSIBLE_CONTEXT_METHODS, () => this.markDirty());
        callBeforeEachCall(context.clock, CLOCK_METHODS, () => this.markDirty());
        await closePages(context);

        return context;
    }

    private forget(context: BrowserContext): void {
        if (this.context === context) {
            this.context = null;
            this.dirty = false;
        }
    }

    private markDirty(): void {
        this.dirty = true;
    }
}

type PersistentContextOptions = {
    /**
     * Set to false with `test.use` for tests that need Playwright's own fresh context. Tests whose
     * context options differ from the project's get one anyway.
     */
    persistentContext: boolean;
};

type InternalTestFixtures = {
    resolvedContextOptions: BrowserContextOptions;
};

type InternalWorkerFixtures = {
    persistentContextPool: PersistentContextPool;
};

const persistentContextOverrides: Pick<Fixtures<
    {},
    {},
    PlaywrightTestArgs & PlaywrightTestOptions & PersistentContextOptions & InternalTestFixtures,
    PlaywrightWorkerArgs & PlaywrightWorkerOptions & InternalWorkerFixtures
>, 'context' | 'page'> = {
    context: async (
        {browser, persistentContext, persistentContextPool, resolvedContextOptions, storageState},
        use,
        testInfo,
    ) => {
        const pool = persistentContextPool;

        if (!pool.enabled || !persistentContext || !isDeepStrictEqual(resolvedContextOptions, pool.baseline)) {
            const fresh = await browser.newContext();

            await use(fresh);
            await fresh.close({reason: 'Test ended.'});

            return;
        }

        const context = await pool.acquire();

        // Pages are closed first: with a page open, setStorageState clears the HTTP cache too.
        await closePages(context);
        await context.setStorageState(withAppOrigin(loadStorageState(storageState), pool.appOrigin));

        const page = await context.newPage();

        if (pool.appOrigin != null) {
            await clearCacheStorage(page, pool.appOrigin);
        }

        const listeners = snapshotListeners(context);

        await use(context);

        // After a failure Playwright snapshots an open page into error-context.md. The pages are
        // then closed by the next test's setup, or with the context when the worker restarts.
        if (testInfo.status === testInfo.expectedStatus) {
            await closePages(context);
        }

        await context.unrouteAll({behavior: 'ignoreErrors'});
        removeListenersAddedSince(context, listeners);
        await pool.release();
    },

    page: async ({context}, use) => {
        await use(context.pages()[0] ?? await context.newPage());
    },
};

export const test = base.extend<PersistentContextOptions & InternalTestFixtures, InternalWorkerFixtures>({
    persistentContext: [true, {option: true}],

    resolvedContextOptions: [async ({
        acceptDownloads,
        baseURL,
        bypassCSP,
        clientCertificates,
        colorScheme,
        contextOptions,
        deviceScaleFactor,
        extraHTTPHeaders,
        geolocation,
        hasTouch,
        httpCredentials,
        ignoreHTTPSErrors,
        isMobile,
        javaScriptEnabled,
        locale,
        offline,
        permissions,
        proxy,
        serviceWorkers,
        timezoneId,
        userAgent,
        viewport,
    }, use) => {
        await use(resolveContextOptions({
            acceptDownloads,
            baseURL,
            bypassCSP,
            clientCertificates,
            colorScheme,
            contextOptions,
            deviceScaleFactor,
            extraHTTPHeaders,
            geolocation,
            hasTouch,
            httpCredentials,
            ignoreHTTPSErrors,
            isMobile,
            javaScriptEnabled,
            locale,
            offline,
            permissions,
            proxy,
            serviceWorkers,
            timezoneId,
            userAgent,
            viewport,
        }));
    }, {box: true}],

    persistentContextPool: [async ({playwright, browserName, connectOptions, video}, use, workerInfo) => {
        const videoMode = typeof video === 'string' ? video : video.mode;

        if (videoMode !== 'off') {
            throw new Error('Video recording needs the fresh context of every test. Run with E2E_FRESH_CONTEXT=1.');
        }

        // keyed on parallelIndex, which a worker restarted after a failure keeps
        const userDataDir = path.join(BROWSER_PROFILES_DIR, String(workerInfo.parallelIndex));
        const pool = new PersistentContextPool(
            playwright.chromium,
            userDataDir,
            resolveContextOptions(workerInfo.project.use),

            // a browser Playwright connects to (as the VS Code extension's does) is not ours to launch
            browserName === 'chromium' && connectOptions == null,
        );

        await use(pool);
        await pool.close('Worker finished.');
    }, {scope: 'worker', box: true, timeout: 0}],

    ...(FRESH_CONTEXT_ONLY ? {} : persistentContextOverrides),
});
