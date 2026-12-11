import type { IDataObject, IExecuteFunctions, IN8nHttpFullResponse, INode } from 'n8n-workflow';
import { vi } from 'vitest';
import { Pocket } from '../nodes/Pocket/Pocket.node';

export const node: INode = {
	id: 'node-1',
	name: 'Pocket',
	type: 'n8n-nodes-pocket.pocket',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

export const credentials = { apiKey: 'pk_test_000', webhookSecret: 'test-secret-000' };

export const BASE = 'https://public.heypocketai.com/api/v1';

/** A full response, as `httpRequestWithAuthentication` returns with `returnFullResponse`. */
export function reply(statusCode: number, body: unknown = {}): IN8nHttpFullResponse {
	return { statusCode, body, headers: {} } as IN8nHttpFullResponse;
}

/** `helpers.httpRequestWithAuthentication` answering each call with the next reply. */
export function httpMock(...replies: IN8nHttpFullResponse[]) {
	const mock = vi.fn();
	for (const r of replies) mock.mockResolvedValueOnce(r);
	return mock;
}

/** The request options of call `n`. */
export const sent = (http: ReturnType<typeof httpMock>, n = 0) => http.mock.calls[n][1] as IDataObject;

/** A resource locator value. */
export const rl = (value: string, mode = 'id') => ({ __rl: true, mode, value });

/** Runs the action node with one set of parameters per input item. */
export function run(items: IDataObject[], http: ReturnType<typeof httpMock>, continueOnFail = false) {
	const ctx = {
		getInputData: () => items.map(() => ({ json: {} })),
		getNodeParameter: (name: string, i: number, fallback?: unknown, options?: IDataObject) => {
			const value = name in items[i] ? items[i][name] : fallback;
			if (options?.extractValue && value && typeof value === 'object' && '__rl' in (value as IDataObject)) {
				return (value as IDataObject).value;
			}
			return value;
		},
		getNode: () => node,
		getCredentials: async () => credentials,
		continueOnFail: () => continueOnFail,
		helpers: { httpRequestWithAuthentication: http },
	} as unknown as IExecuteFunctions;
	return new Pocket().execute.call(ctx);
}
