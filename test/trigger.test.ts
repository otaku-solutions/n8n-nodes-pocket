import { createHmac } from 'crypto';
import type { IDataObject, IHookFunctions, IWebhookFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { PocketTrigger } from '../nodes/PocketTrigger/PocketTrigger.node';
import { actionItemsOf, verifySignature } from '../nodes/PocketTrigger/webhook';
import { credentials, node } from './helpers';

const SECRET = credentials.webhookSecret;
const NOW = 1_800_000_000_000;

const payload = {
	event: 'summary.completed',
	timestamp: '2026-02-18T12:00:00.000Z',
	user: { id: 'user_1', email: 'nathan@example.com' },
	recording: { id: 'rec_1', title: 'Team Standup' },
	summarizations: {
		sum_1: {
			v2: {
				actionItems: {
					actionItems: [
						{ id: 'a1', title: 'Ship v2', status: 'TODO' },
						{ id: 'a2', title: 'Review docs', status: 'TODO' },
					],
				},
			},
		},
	},
};

function sign(body: string, timestamp = String(NOW), secret = SECRET) {
	return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

function delivery(
	body: string,
	headers: IDataObject,
	params: IDataObject = {},
	creds: IDataObject = credentials,
) {
	const status = vi.fn();
	const json = vi.fn();
	status.mockReturnValue({ json });
	const values: IDataObject = { events: ['summary.completed'], options: {}, ...params };
	const ctx = {
		getRequestObject: () => ({ headers, rawBody: Buffer.from(body), body: JSON.parse(body) }),
		getResponseObject: () => ({ status }),
		getNodeParameter: (name: string, fallback?: unknown) =>
			name in values ? values[name] : fallback,
		getCredentials: async () => creds,
		getNode: () => node,
		helpers: { returnJsonArray: (records: IDataObject[]) => records.map((json) => ({ json })) },
	} as unknown as IWebhookFunctions;
	return { ctx, status };
}

describe('verifySignature', () => {
	const body = JSON.stringify(payload);
	const headers = { 'x-heypocket-timestamp': String(NOW), 'x-heypocket-signature': sign(body) };

	it('accepts a delivery signed with the secret', () => {
		expect(verifySignature(SECRET, headers, body, NOW)).toBe(true);
	});

	it('refuses a body changed by one byte, a wrong secret, a missing header and an old timestamp', () => {
		expect(verifySignature(SECRET, headers, `${body} `, NOW)).toBe(false);
		expect(verifySignature('other', headers, body, NOW)).toBe(false);
		expect(verifySignature(SECRET, { 'x-heypocket-timestamp': String(NOW) }, body, NOW)).toBe(
			false,
		);
		expect(verifySignature(SECRET, headers, body, NOW + 6 * 60 * 1000)).toBe(false);
		expect(verifySignature('', headers, body, NOW)).toBe(false);
	});
});

describe('webhook', () => {
	const body = JSON.stringify(payload);

	it('starts the workflow with the payload when the signature matches', async () => {
		vi.spyOn(Date, 'now').mockReturnValue(NOW);
		const { ctx } = delivery(body, {
			'x-heypocket-timestamp': String(NOW),
			'x-heypocket-signature': sign(body),
		});
		const result = await new PocketTrigger().webhook.call(ctx);
		expect(result.workflowData?.[0][0].json).toEqual(payload);
		vi.restoreAllMocks();
	});

	it('answers 401 and starts nothing when the signature is wrong', async () => {
		vi.spyOn(Date, 'now').mockReturnValue(NOW);
		const { ctx, status } = delivery(body, {
			'x-heypocket-timestamp': String(NOW),
			'x-heypocket-signature': 'ab',
		});
		const result = await new PocketTrigger().webhook.call(ctx);
		expect(status).toHaveBeenCalledWith(401);
		expect(result).toEqual({ noWebhookResponse: true });
		vi.restoreAllMocks();
	});

	it('acknowledges events not chosen and starts nothing', async () => {
		const { ctx } = delivery(
			body,
			{},
			{ events: ['recording.created'], options: { verifySignature: false } },
		);
		expect(await new PocketTrigger().webhook.call(ctx)).toEqual({});
	});

	it('returns one item per action item when asked', async () => {
		const { ctx } = delivery(
			body,
			{},
			{ options: { verifySignature: false, output: 'actionItems' } },
		);
		const result = await new PocketTrigger().webhook.call(ctx);
		const items = result.workflowData?.[0] ?? [];
		expect(items.map((i) => i.json.id)).toEqual(['a1', 'a2']);
		expect(items[0].json).toMatchObject({
			summarizationId: 'sum_1',
			event: 'summary.completed',
			recording: { id: 'rec_1' },
		});
	});
});

describe('actionItemsOf', () => {
	it('is empty for a payload without summaries', () => {
		expect(actionItemsOf({ event: 'recording.created' })).toEqual([]);
	});

	it('reads the actions[] list the REST API sends', () => {
		const items = actionItemsOf({
			event: 'action_items.updated',
			recording: { id: 'r1' },
			summarizations: {
				s1: { v2: { actionItems: { actions: [{ id: 'a1', label: 'Call back' }] } } },
			},
		});
		expect(items).toEqual([
			expect.objectContaining({
				id: 'a1',
				label: 'Call back',
				summarizationId: 's1',
				recording: { id: 'r1' },
			}),
		]);
	});
});

describe('webhook lifecycle', () => {
	const hooks = new PocketTrigger().webhookMethods.default;
	const hook = (options: IDataObject, creds: IDataObject) =>
		({
			getNodeParameter: (name: string, fallback?: unknown) =>
				name === 'options' ? options : fallback,
			getCredentials: async () => creds,
			getNode: () => node,
		}) as unknown as IHookFunctions;

	it('has nothing to register: Pocket webhooks are added in the Pocket app', async () => {
		expect(await hooks.checkExists.call(hook({}, credentials))).toBe(false);
		expect(await hooks.create.call(hook({}, credentials))).toBe(true);
		expect(await hooks.delete.call(hook({}, credentials))).toBe(true);
	});

	it('refuses to activate without a signing secret while verification is on', async () => {
		await expect(hooks.create.call(hook({}, { apiKey: 'pk_test_000' }))).rejects.toBeInstanceOf(
			NodeOperationError,
		);
		expect(
			await hooks.create.call(hook({ verifySignature: false }, { apiKey: 'pk_test_000' })),
		).toBe(true);
	});
});
