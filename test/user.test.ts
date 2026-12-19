import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { settingsPatch } from '../nodes/Pocket/resources/user';
import { BASE, httpMock, reply, rl, run, sent } from './helpers';

describe('User: Get Many', () => {
	it('pages through members and sends the search text as q', async () => {
		const http = httpMock(
			reply(200, { success: true, data: [{ user_id: 'u1' }], pagination: { has_more: true } }),
			reply(200, { success: true, data: [{ user_id: 'u2' }], pagination: { has_more: false } }),
		);
		const [items] = await run(
			[{ resource: 'user', operation: 'getAll', returnAll: true, filters: { q: 'nathan' } }],
			http,
		);
		expect(sent(http)).toMatchObject({
			method: 'GET',
			url: `${BASE}/public/users`,
			qs: { q: 'nathan', page: 1, limit: 100 },
		});
		expect(items.map((i) => i.json.user_id)).toEqual(['u1', 'u2']);
	});

	it('explains that a personal key is refused', async () => {
		const http = httpMock(
			reply(403, {
				success: false,
				data: null,
				error: 'user keys not allowed',
				error_code: 'USER_KEY_NOT_ALLOWED',
			}),
		);
		const error = await run(
			[{ resource: 'user', operation: 'getAll', returnAll: true }],
			http,
		).catch((e: unknown) => e);
		expect(error).toBeInstanceOf(NodeApiError);
		expect((error as NodeApiError).message).toBe(
			'This operation needs an organization API key [item 0]',
		);
		expect((error as NodeApiError).description).toContain('USER_KEY_NOT_ALLOWED');
	});
});

describe('User: Get Settings', () => {
	it('asks for the chosen sections and can leave notifications out', async () => {
		const http = httpMock(
			reply(200, { success: true, data: { user: { user_id: 'u1' }, settings: {} } }),
		);
		const [[item]] = await run(
			[
				{
					resource: 'user',
					operation: 'getSettings',
					userId: rl('u1'),
					options: { include: ['profile', 'tags'], includeNotifications: false },
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({
			method: 'GET',
			url: `${BASE}/public/users/u1/settings`,
			qs: { include: 'profile,tags', include_notifications: false },
		});
		expect(item.json).toEqual({ user: { user_id: 'u1' }, settings: {} });
	});

	it('reads every page of preferences and returns them as one list', async () => {
		const http = httpMock(
			reply(200, {
				success: true,
				data: {
					user: { user_id: 'u1' },
					preferences: { data: [{ id: 'p1' }], pagination: { has_more: true } },
				},
			}),
			reply(200, {
				success: true,
				data: {
					user: { user_id: 'u1' },
					preferences: { data: [{ id: 'p2' }], pagination: { has_more: false } },
				},
			}),
		);
		const [[item]] = await run(
			[
				{
					resource: 'user',
					operation: 'getSettings',
					userId: rl('u1'),
					options: { include: ['preferences'] },
				},
			],
			http,
		);
		expect(sent(http).qs).toMatchObject({
			include: 'preferences',
			preferences_page: 1,
			preferences_limit: 200,
		});
		expect(sent(http, 1).qs).toMatchObject({ preferences_page: 2 });
		expect(item.json.preferences).toEqual([{ id: 'p1' }, { id: 'p2' }]);
	});
});

describe('User: Update Settings', () => {
	it('builds each section only when it has values', () => {
		expect(
			settingsPatch(
				{
					selected_theme: 'executive_summary',
					auto_transcription: false,
					highlight_time: '22:00',
					profile: '# Me',
				},
				{
					create: [
						{ command: 'Add follow-ups', command_type: 'manual', preference_content: 'Always.' },
					],
					update: [{ id: 'p5', preference_content: 'New' }],
					delete: [{ id: 'p6' }],
				},
			),
		).toEqual({
			settings: { selected_theme: 'executive_summary', auto_transcription: false },
			notifications: { highlight_time: '22:00' },
			profile: { profile: '# Me' },
			preferences: [
				{ command: 'Add follow-ups', command_type: 'manual', preference_content: 'Always.' },
				{ id: 'p5', preference_content: 'New' },
				{ id: 'p6', delete: true },
			],
		});
		expect(settingsPatch({ conversation_language: '' }, {})).toEqual({});
	});

	it('sends preference metadata and only the update fields that are set', () => {
		expect(
			settingsPatch(
				{},
				{
					create: [
						{
							command: 'Add follow-ups',
							command_type: 'manual',
							preference_content: 'Always.',
							metadata: '{"team":"sales"}',
						},
					],
					update: [
						{
							id: 'p5',
							command: 'Shorter',
							command_type: '',
							preference_content: '',
							metadata: '{}',
						},
						{ id: 'p7', command_type: 'manual', metadata: { origin: 'n8n' } },
					],
				},
			),
		).toEqual({
			preferences: [
				{
					command: 'Add follow-ups',
					command_type: 'manual',
					preference_content: 'Always.',
					metadata: { team: 'sales' },
				},
				{ id: 'p5', command: 'Shorter' },
				{ id: 'p7', command_type: 'manual', metadata: { origin: 'n8n' } },
			],
		});
		expect(() => settingsPatch({}, { create: [{ command: 'x', metadata: '[1]' }] })).toThrow(
			/JSON object/,
		);
		expect(() => settingsPatch({}, { create: [{ command: 'x', metadata: 'nope' }] })).toThrow(
			/JSON object/,
		);
	});

	it('sends a PATCH and returns what Pocket applied', async () => {
		const http = httpMock(
			reply(200, { success: true, applied: { settings: true }, profile_version: 8 }),
		);
		const [[item]] = await run(
			[
				{
					resource: 'user',
					operation: 'updateSettings',
					userId: rl('u1', 'list'),
					updateFields: { reminder_notifications_enabled: false },
					preferences: {},
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({ method: 'PATCH', url: `${BASE}/public/users/u1/settings` });
		expect(sent(http).body).toEqual({ notifications: { reminder_notifications_enabled: false } });
		expect(item.json).toEqual({
			user_id: 'u1',
			success: true,
			applied: { settings: true },
			profile_version: 8,
		});
	});

	it('refuses an empty update before calling Pocket', async () => {
		const http = httpMock();
		await expect(
			run(
				[
					{
						resource: 'user',
						operation: 'updateSettings',
						userId: rl('u1'),
						updateFields: {},
						preferences: {},
					},
				],
				http,
			),
		).rejects.toBeInstanceOf(NodeOperationError);
		expect(http).not.toHaveBeenCalled();
	});
});
