import http from 'http';
import type {AddressInfo} from 'net';

export interface IFakeAIProvider {
    /** For the provider's `base_url`. The e2e server uses host networking, so it reaches localhost. */
    baseUrl: string;
    model: string;
    close(): Promise<void>;
}

/**
 * Prefixed to each paragraph of a rewrite or translation answer, or to the whole text when it has
 * none (plain text fields, and the captions and alt texts a translation sends)
 */
export const FAKE_REWRITE_PREFIX = 'Rewritten: ';

// Read from the user message only: the system prompt has an example section of its own
const FIELD_SECTION_RE = /<field name="([^"]+)">([\s\S]*?)<\/field>/g;

function rewriteSection(text: string): string {
    // Tags and block placeholders are kept, the server checks them. Paragraphs in quotes and table
    // cells get the prefix too, so a test can tell those blocks came from the answer.
    return text.includes('<p>')
        ? text.split('<p>').join(`<p>${FAKE_REWRITE_PREFIX}`)
        : `${FAKE_REWRITE_PREFIX}${text}`;
}

/** Each section of the article answered under its own name, or null for a run that answers in JSON */
function answerSections(body: string): string | null {
    let userMessage = '';

    try {
        const messages: Array<{role: string; content: string}> = JSON.parse(body).messages ?? [];

        userMessage = messages.filter(({role}) => role === 'user').map(({content}) => content).join('\n');
    } catch {
        return null;
    }

    const sections = Array.from(userMessage.matchAll(FIELD_SECTION_RE));

    if (sections.length === 0) {
        return null;
    }

    return sections.map(([, name, text]) => `<field name="${name}">${rewriteSection(text)}</field>`).join('\n');
}

/**
 * Answers the two OpenAI-compatible routes the server calls, so AI actions run through the real
 * backend without a paid model. A suggestion or a summary gets `answers` in the JSON form the
 * server asks for; a rewrite or a translation gets each field back with {@link FAKE_REWRITE_PREFIX}
 * at the start of its text.
 */
export function startFakeAIProvider(answers: Array<string>): Promise<IFakeAIProvider> {
    const model = 'fake-model';

    const server = http.createServer((request, response) => {
        const send = (status: number, body: unknown) => {
            response.writeHead(status, {'Content-Type': 'application/json'});
            response.end(JSON.stringify(body));
        };
        const chunks: Array<Buffer> = [];

        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
            if (request.method === 'GET' && request.url?.endsWith('/models')) {
                send(200, {data: [{id: model}]});
            } else if (request.method === 'POST' && request.url?.endsWith('/chat/completions')) {
                const content = answerSections(Buffer.concat(chunks).toString('utf-8'))
                    ?? JSON.stringify({suggestions: answers});

                send(200, {
                    model,
                    choices: [{message: {role: 'assistant', content}}],
                    usage: {prompt_tokens: 10, completion_tokens: 10},
                });
            } else {
                send(404, {error: {message: 'not found'}});
            }
        });
    });

    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const {port} = server.address() as AddressInfo;

            resolve({
                baseUrl: `http://127.0.0.1:${port}/v1`,
                model,
                close: () => new Promise((done) => server.close(() => done())),
            });
        });
    });
}
