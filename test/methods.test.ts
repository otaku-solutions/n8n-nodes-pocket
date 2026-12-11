import type { ILoadOptionsFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { getFolders, getTags, searchRecordings, searchUsers } from '../nodes/Pocket/shared/methods';
import { BASE, httpMock, node, reply, sent } from './helpers';

const loader = (http: ReturnType<typeof httpMock>) =>
	({ getNode: () => node, helpers: { httpRequestWithAuthentication: http } }) as unknown as ILoadOptionsFunctions;

describe('list search and load options', () => {
	it('filters recordings by title and hands out the next page', async () => {
		const http = httpMock(
			reply(200, {
				success: true,
				data: [
					{ id: 'r1', title: 'Team Standup', recording_at: '2026-02-17T15:02:00Z' },
					{ id: 'r2', title: 'Client call' },
				],
				pagination: { has_more: true },
			}),
		);
		const result = await searchRecordings.call(loader(http), 'standup');
		expect(sent(http)).toMatchObject({ url: `${BASE}/public/recordings`, qs: { page: 1, limit: 100 } });
		expect(result).toEqual({ results: [{ name: 'Team Standup (2026-02-17)', value: 'r1' }], paginationToken: '2' });
	});

	it('searches members with q', async () => {
		const http = httpMock(
			reply(200, { success: true, data: [{ user_id: 'u1', email: 'nathan@example.com', display_name: 'Nathan' }] }),
		);
		const result = await searchUsers.call(loader(http), 'nat', '3');
		expect(sent(http).qs).toEqual({ page: 3, limit: 100, q: 'nat' });
		expect(result).toEqual({ results: [{ name: 'Nathan (nathan@example.com)', value: 'u1' }], paginationToken: undefined });
	});

	it('sorts tags and names folders by their path', async () => {
		const tags = await getTags.call(
			loader(httpMock(reply(200, { success: true, data: [{ id: 't2', name: 'Work' }, { id: 't1', name: 'Calls' }] }))),
		);
		expect(tags).toEqual([
			{ name: 'Calls', value: 't1' },
			{ name: 'Work', value: 't2' },
		]);
		const folders = await getFolders.call(
			loader(
				httpMock(
					reply(200, {
						success: true,
						data: [{ id: 's1', name: 'Personal', children: [{ id: 'f1', name: 'Clients', parent_folder_id: 's1' }] }],
					}),
				),
			),
		);
		expect(folders).toEqual([
			{ name: 'Personal', value: 's1' },
			{ name: 'Personal / Clients', value: 'f1' },
		]);
	});
});
