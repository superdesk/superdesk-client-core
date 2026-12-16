import * as request from 'request';
import {Browser, BrowserContext, expect, Locator, Page} from '@playwright/test';
import {getLoggedOutStorageState, getStorageState} from './storage-state';

export const SUPERDESK_API_URL = (process.env.SUPERDESK_URL || 'http://localhost:5002/api').replace(/\/$/, '');

export function restoreDatabaseSnapshot(options?: {snapshotName?: string}): Promise<void> {
    const name = options?.snapshotName ?? 'main';

    return new Promise((resolve, reject) => {
        request.post({
            uri: `${SUPERDESK_API_URL}/restore_record`,
            method: 'POST',
            timeout: 30000,
            json: {name},
        }, (error, response) => {
            if (error != null) {
                reject(new Error(`Restoring the "${name}" snapshot failed: ${error.message}`));
            } else if (response.statusCode !== 201) {
                reject(new Error(`Restoring the "${name}" snapshot failed with status ${response.statusCode}`));
            } else {
                resolve();
            }
        });
    });
}

/**
 * ['a', 'b', 'c'] computes to '[data-test-id="a"] [data-test-id="b"] [data-test-id="c"]'
 *
 * ['a', 'b=c'] computes to '[data-test-id="a"] [data-test-id="b"][data-test-value="c"]'
 */
const getTestSelector = (...testIds: Array<string>) => {
    const selector = testIds
        .map((testId) => {
            if (testId.includes('=')) {
                const [id, value] = testId.split('=');

                return `[data-test-id="${id}"][data-test-value="${value}"]`;
            } else {
                return `[data-test-id="${testId}"]`;
            }
        })
        .join(' ');

    return selector;
};

export const s = getTestSelector;

/**
 * Presses a key `times` in a row. Counted arrow presses are how a spec moves the caret inside
 * editor3: Home/End do not move it on macOS, and a character offset is the only address a
 * contenteditable exposes to the keyboard.
 */
export async function pressRepeatedly(page: Page, key: string, times: number): Promise<void> {
    for (let i = 0; i < times; i++) {
        await page.keyboard.press(key);
    }
}

export async function login(page: Page): Promise<void> {
    await loginAs(page, 'admin', 'admin');
}

/**
 * Logs a named user in through the login form, for specs that need a second
 * actor alongside the committed admin `storageState`.
 *
 * Only the users documented in `e2e/WRITING_TESTS.md` have a known password;
 * the snapshot stores bcrypt hashes and there is no API to set one.
 *
 * `landsOn` is the test id of the landing page. Users without the `dashboard`
 * privilege never reach the default `dashboard` and must name what they land on.
 */
export async function loginAs(
    page: Page,
    username: string,
    password: string,
    options?: {landsOn?: string},
): Promise<void> {
    await page.goto('/');

    const loginPage = page.getByTestId('login-page');

    await loginPage.getByTestId('username').fill(username);
    await loginPage.getByTestId('password').fill(password);
    await loginPage.getByTestId('submit').click();

    await expect(page.getByTestId(options?.landsOn ?? 'dashboard')).toBeVisible();
}

// One MailCrab serves every e2e slot, so the URL is not per slot.
const MAILCRAB_URL = (process.env.MAILCRAB_URL || 'http://localhost:1080').replace(/\/$/, '');

interface IMailcrabMessage {
    id: string;
    subject: string;
    date: string;
    to: Array<{email: string}>;
}

async function readMailcrab<T>(page: Page, path: string): Promise<T> {
    const response = await page.request.get(`${MAILCRAB_URL}/api/${path}`);

    if (!response.ok()) {
        throw new Error(`MailCrab ${path} answered ${response.status()}: ${await response.text()}`);
    }

    return response.json();
}

// MailCrab is shared by every e2e slot, so an email only counts when it is addressed to `to`,
// is not in `knownMessageIds`, and links to this run's client origin.
async function waitForEmailedLink(
    page: Page,
    options: {
        to: string;
        knownMessageIds: Set<string>;
        isWanted: (message: IMailcrabMessage) => boolean;
        linkPattern: RegExp;
        description: string;
    },
): Promise<string> {
    const {to, knownMessageIds, isWanted, linkPattern, description} = options;
    const clientOrigin = new URL(page.url()).origin;
    let link = '';

    await expect.poll(async () => {
        const candidates = (await readMailcrab<Array<IMailcrabMessage>>(page, 'messages'))
            .filter((message) => !knownMessageIds.has(message.id))
            .filter(isWanted)
            .filter((message) => message.to.some((recipient) => recipient.email === to))
            .sort((a, b) => b.date.localeCompare(a.date));

        for (const candidate of candidates) {
            const body = await readMailcrab<{text: string}>(page, `message/${candidate.id}`);
            const found = body.text.match(linkPattern)?.find((url) => url.startsWith(clientOrigin));

            if (found != null) {
                link = found;
                break;
            }
        }

        return link;
    }, {timeout: 20000, message: `No ${description} email for ${to} arrived in MailCrab`}).not.toBe('');

    return link;
}

/**
 * Sets a password for the account owning `email` through the "Forgot password?"
 * flow and MailCrab. Call while signed out. The `main` snapshot documents a
 * plaintext password for the admin only and no API sets one directly.
 */
export async function setPasswordThroughResetEmail(
    page: Page,
    {email, password}: {email: string; password: string},
): Promise<void> {
    await page.goto('/#/reset-password/');

    const resetPage = page.getByTestId('reset-password-page');

    await resetPage.getByTestId('email').fill(email);

    const knownMessageIds = await getMailcrabMessageIds(page);

    // A page.request call issued while this POST is in flight cancels it and no
    // email is sent, so polling must wait for the response.
    const tokenRequest = page.waitForResponse(
        (response) => response.url().includes('/api/reset_user_password')
            && response.request().method() === 'POST',
    );

    await resetPage.getByTestId('get-token').click();
    await tokenRequest;

    const resetLink = await waitForEmailedLink(page, {
        to: email,
        knownMessageIds,
        isWanted: (message) => message.subject === 'Reset password',
        linkPattern: /https?:\/\/[^\s]+reset-password[^\s]+/g,
        description: 'reset-password',
    });

    await page.goto(resetLink);

    const newPassword = resetPage.getByTestId('password');

    // The form stays hidden until the controller has validated the token.
    await expect(newPassword).toBeVisible();
    await newPassword.fill(password);
    await resetPage.getByTestId('password-confirm').fill(password);
    await resetPage.getByTestId('submit').click();

    await expect(page.getByTestId('login-page')).toBeVisible();
}

export async function getMailcrabMessageIds(page: Page): Promise<Set<string>> {
    return new Set((await readMailcrab<Array<IMailcrabMessage>>(page, 'messages')).map((message) => message.id));
}

export function getEmailedLink(
    page: Page,
    {to, subject, knownMessageIds}: {to: string; subject: string; knownMessageIds: Set<string>},
): Promise<string> {
    return waitForEmailedLink(page, {
        to,
        knownMessageIds,
        isWanted: (message) => message.subject.includes(subject),
        linkPattern: /https?:\/\/\S+/g,
        description: `"${subject}"`,
    });
}

/**
 * Test-side workaround for the "Your session has expired" overlay race that
 * only reproduces under the `legacy` DB snapshot.
 *
 * Why this exists:
 *   1. `restoreDatabaseSnapshot({snapshotName: 'legacy'})` wipes the DB.
 *   2. `login(page)` issues a fresh session token into the just-wiped DB.
 *   3. The first save/publish action works.
 *   4. A backend background process invalidates that just-issued token (the
 *      exact mechanism lives in superdesk-core's session lifecycle and is
 *      out of scope for this client repo to fix).
 *   5. The next client request returns HTTP 401.
 *   6. The auth interceptor at scripts/core/auth/auth.ts:30,53 calls
 *      `session.expire()` and broadcasts LOGOUT.
 *   7. scripts/core/auth/login-modal-directive.ts:128-146 renders the
 *      `.login-screen` overlay from scripts/core/auth/login-modal.html,
 *      with `<p class="session-error">Your session has expired.</p>` on
 *      the `ng-if="identity._id"` (mid-session) branch.
 *   8. That overlay covers the article list and swallows every subsequent
 *      context-menu / topbar click until dismissed.
 *
 * The `main` snapshot does not exhibit this — only `legacy`.
 *
 * This helper detects the mid-session overlay (the selector keys off the
 * `.session-error` element which only renders for *mid-session* expiry,
 * never on a fresh login page — so calling it as a no-op anywhere is safe)
 * and re-authenticates in place so the test can continue.
 *
 * TODO(backend): re-bake the legacy Mongo snapshot so the admin entry in
 * the `auth` collection either does not exist (forcing a clean login via
 * login()) or carries a token valid for the full test run. That would
 * eliminate the race and every dismissSessionExpiry() call below would
 * become dead code. Tracked separately; out of scope for this client repo
 * because it requires editing `e2e/server/dump/full/legacy/superdesk_e2e/`
 * fixtures and verifying no other consumers of the snapshot regress.
 */
export async function dismissSessionExpiry(page: Page): Promise<void> {
    const overlay = page.locator('.login-screen .session-error');

    // isVisible() is synchronous (no implicit wait), so use waitFor with a
    // short timeout. The overlay appears after a mid-session 401 round-trip,
    // so we need to give the interceptor a beat to render it.
    try {
        await overlay.waitFor({state: 'visible', timeout: 2000});
    } catch {
        return;
    }

    await page.locator(s('login-page', 'username')).fill('admin');
    await page.locator(s('login-page', 'password')).fill('admin');
    await page.locator(s('login-page', 'submit')).click();
    await expect(page.locator('.login-screen')).toBeHidden();
}

export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

/**
 * A helper to make code shorter, but maintain selector scoping.
 *
 * Without this helper:
 *
 * ```
 * await page.locator(s('desk-config-modal', 'field--name')).fill('desk 7');
 * await page.locator(s('desk-config-modal', 'field--source')).fill('desk 7');
 * await page.locator(s('desk-config-modal')).getByRole('button', {name: 'test'}).click();
 * ```
 *
 * With this helper:
 * ```
 * await withTestContext('desk-config-modal', async ({cs}) => {
 *      await page.locator(cs('field--name')).fill('desk 7');
 *      await page.locator(cs('field--source')).fill('from desk 7');
 *      await page.locator(cs()).getByRole('button', {name: 'test'}).click();
 * });
 */
export function withTestContext(
    selector: string,
    callback: (
        options: {
            // cs - contextualized selector
            cs: (...testIds: Array<string>) => string;
        }
    ) => Promise<void>,
): Promise<void> {
    const getTestSelectorWithContext = (...testIds: Array<string>) => getTestSelector(selector, ...testIds);

    return callback({cs: getTestSelectorWithContext});
}

export async function waitForToastMessage(page: Page, type: string, text: string): Promise<void> {
    const selector = s(`notification--${type}=${text}`);

    await expect(page.locator(selector)).toBeVisible();
    await expect(page.locator(selector)).toHaveText(`${text}`);
    await expect(page.locator(selector)).not.toBeVisible();
}

export async function getCellValueByColumTitle(
    table: Locator,
    row: Locator,
    tableHeading: string,
): Promise<String> {
    const headers = table.locator('thead tr th');
    const count = await headers.count();
    let columnIndex = -1;

    for (let i = 0; i < count; i++) {
        const text = await headers.nth(i).innerText();

        if (text === tableHeading) {
            columnIndex = i;
            break;
        }
    }

    if (columnIndex === -1) {
        throw new Error(`Column heading "${tableHeading}" not found in table`);
    }

    const item = row.locator(`td:nth-child(${columnIndex + 1})`);

    return item.innerText();
}

/**
 * Asserts an error notification came up, then dismisses it: notifications stack over the
 * send / publish panel, where they can swallow the next click on Publish.
 */
export async function expectErrorNotification(page: Page, text: string | RegExp): Promise<void> {
    const notification = page.getByTestId('notifications').getByTestId('notification--error')
        .filter({hasText: text});

    await expect(notification).toBeVisible();
    await notification.click({timeout: 2000}).catch(() => undefined);
    await expect(notification).toBeHidden();
}

/**
 * A second authoring-react session, as the default admin or logged in as `actor`. Contexts made
 * from the `browser` fixture outlive a failed test, so the caller closes it in a `finally`, and
 * anything that throws before handing it over closes it here.
 */
export async function newSession(
    browser: Browser,
    actor?: {username: string; password: string},
): Promise<{context: BrowserContext; page: Page}> {
    const context = await browser.newContext({
        storageState: actor == null
            ? getStorageState({}, {authoringReact: true})
            : getLoggedOutStorageState({authoringReact: true}),
    });

    try {
        const page = await context.newPage();

        if (actor != null) {
            await loginAs(page, actor.username, actor.password);
        }

        return {context, page};
    } catch (error) {
        await context.close();

        throw error;
    }
}

/**
 * The unread notifications badge of the main menu. It has no test id (an angular template) and the
 * authoring sidebar reuses its element id, so it is taken by position.
 */
export function getUnreadNotificationsBadge(page: Page): Locator {
    return page.locator('#unread-count').first();
}
