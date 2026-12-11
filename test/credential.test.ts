import { describe, expect, it } from 'vitest';
import { PocketApi } from '../credentials/PocketApi.credentials';

describe('PocketApi credential', () => {
	const credential = new PocketApi();

	it('sends the key as a bearer token', () => {
		expect(credential.authenticate).toEqual({
			type: 'generic',
			properties: { headers: { Authorization: '=Bearer {{$credentials.apiKey}}' } },
		});
	});

	it('tests against the tag list', () => {
		expect(credential.test.request).toMatchObject({
			baseURL: 'https://public.heypocketai.com/api/v1',
			url: '/public/tags',
			method: 'GET',
		});
	});

	it('hides both secrets', () => {
		for (const name of ['apiKey', 'webhookSecret']) {
			expect(credential.properties.find((p) => p.name === name)?.typeOptions?.password).toBe(true);
		}
	});
});
