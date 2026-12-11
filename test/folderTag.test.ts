import { describe, expect, it } from 'vitest';
import { BASE, httpMock, reply, run, sent } from './helpers';

const tree = [
	{
		id: 's1',
		name: 'Personal',
		kind: 'space',
		children: [{ id: 'f1', name: 'Clients', kind: 'folder', parent_folder_id: 's1', children: [{ id: 'f2', name: 'Acme', kind: 'folder', parent_folder_id: 'f1' }] }],
	},
];

describe('Folder: Get Many', () => {
	it('returns one item per folder by default', async () => {
		const http = httpMock(reply(200, { success: true, data: tree }));
		const [items] = await run([{ resource: 'folder', operation: 'getAll', returnAll: true }], http);
		expect(sent(http)).toMatchObject({ method: 'GET', url: `${BASE}/public/folders` });
		expect(items.map((i) => [i.json.id, i.json.depth])).toEqual([
			['s1', 0],
			['f1', 1],
			['f2', 2],
		]);
		expect(items[0].json.children).toBeUndefined();
	});

	it('keeps the tree when asked, and applies the limit', async () => {
		const http = httpMock(reply(200, { success: true, data: tree }), reply(200, { success: true, data: tree }));
		const [kept] = await run([{ resource: 'folder', operation: 'getAll', returnAll: true, options: { keepTree: true } }], http);
		expect(kept).toHaveLength(1);
		const [limited] = await run([{ resource: 'folder', operation: 'getAll', returnAll: false, limit: 2 }], http);
		expect(limited).toHaveLength(2);
	});
});

describe('Tag: Get Many', () => {
	it('returns one item per tag', async () => {
		const http = httpMock(reply(200, { success: true, data: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }));
		const [items] = await run([{ resource: 'tag', operation: 'getAll', returnAll: false, limit: 1 }], http);
		expect(sent(http)).toMatchObject({ method: 'GET', url: `${BASE}/public/tags` });
		expect(items).toEqual([{ json: { id: 't1', name: 'A' }, pairedItem: { item: 0 } }]);
	});
});

describe('continueOnFail', () => {
	it('puts the message on the failed item and carries on', async () => {
		const http = httpMock(reply(401, { success: false, error: 'unauthorized' }), reply(200, { success: true, data: [] }));
		const [items] = await run(
			[
				{ resource: 'tag', operation: 'getAll', returnAll: true },
				{ resource: 'tag', operation: 'getAll', returnAll: true },
			],
			http,
			true,
		);
		expect(items).toEqual([{ json: { error: "Pocket didn't accept the API key [item 0]" }, pairedItem: { item: 0 } }]);
	});
});
