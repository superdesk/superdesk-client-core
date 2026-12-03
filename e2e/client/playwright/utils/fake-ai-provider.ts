import http from 'http';
import type {AddressInfo} from 'net';

export interface IFakeAIProvider {
    /** For the provider's `base_url`. The e2e server uses host networking, so it reaches localhost. */
    baseUrl: string;
    model: string;
    close(): Promise<void>;
}

/**
 * Answers the two OpenAI-compatible routes the server calls, so AI actions run through the real
 * backend without a paid model. Every completion returns `answers` in the JSON form the server asks for.
 */
export function startFakeAIProvider(answers: Array<string>): Promise<IFakeAIProvider> {
    const model = 'fake-model';

    const server = http.createServer((request, response) => {
        const send = (status: number, body: unknown) => {
            response.writeHead(status, {'Content-Type': 'application/json'});
            response.end(JSON.stringify(body));
        };

        // drain the body so the connection can be reused
        request.resume();
        request.on('end', () => {
            if (request.method === 'GET' && request.url?.endsWith('/models')) {
                send(200, {data: [{id: model}]});
            } else if (request.method === 'POST' && request.url?.endsWith('/chat/completions')) {
                send(200, {
                    model,
                    choices: [{message: {role: 'assistant', content: JSON.stringify({suggestions: answers})}}],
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
