import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { BASE, httpMock, reply, rl, run, sent } from './helpers';

const recording = {
	id: 'rec_1',
	title: 'Team Standup',
	created_at: '2026-02-18T11:30:00Z',
	updated_at: '2026-02-18T12:00:00Z',
	recording_at: '2026-02-17T15:02:00Z',
	duration: 1800,
	language: 'English',
	state: 'completed',
	folder_id: 'f1',
	recorded_by: { user_id: 'u1', display_name: 'Nathan', email: 'nathan@example.com' },
	speakers: { SPEAKER_00: { name: 'Nathan', speakerId: 'spk_1' } },
	tags: [{ id: 't1', name: '1:1s', color: '#33aaff' }],
	summarizations: {
		sum_1: {
			v2: {
				summary: { markdown: '## Key Decisions' },
				actionItems: {
					actions: [
						{
							id: 'a1',
							label: 'Ship v2',
							assignee: 'Nathan',
							dueDate: '2026-02-20',
							priority: 'P1',
							status: 'TODO',
						},
					],
				},
			},
		},
	},
	summarizations_errors: [],
	transcript: {
		segments: [
			{ start: 0, end: 3.5, speaker: 'SPEAKER_00', speakerName: 'Nathan', text: "Let's start." },
			{ start: 65, end: 66, speaker: 'SPEAKER_01', text: 'Sure.' },
		],
	},
};

describe('Recording: Get Many', () => {
	it('pages until has_more is false and sends the filters as Pocket names them', async () => {
		const http = httpMock(
			reply(200, {
				success: true,
				data: [{ id: 'r1' }, { id: 'r2' }],
				pagination: { has_more: true },
			}),
			reply(200, { success: true, data: [{ id: 'r3' }], pagination: { has_more: false } }),
		);
		const [items] = await run(
			[
				{
					resource: 'recording',
					operation: 'getAll',
					returnAll: true,
					filters: {
						startDate: '2026-02-01T00:00:00.000Z',
						endDate: '2026-02-28',
						tagIds: ['t1', 't2'],
					},
					options: { output: 'raw' },
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({
			method: 'GET',
			url: `${BASE}/public/recordings`,
			qs: {
				start_date: '2026-02-01',
				end_date: '2026-02-28',
				tag_ids: 't1,t2',
				page: 1,
				limit: 100,
			},
		});
		expect(sent(http, 1).qs).toMatchObject({ page: 2 });
		expect(items.map((i) => i.json.id)).toEqual(['r1', 'r2', 'r3']);
		expect(items[2].pairedItem).toEqual({ item: 0 });
	});

	it('stops at the limit and asks only for what it needs', async () => {
		const http = httpMock(
			reply(200, {
				success: true,
				data: [{ id: 'r1' }, { id: 'r2' }],
				pagination: { has_more: true },
			}),
		);
		const [items] = await run(
			[
				{
					resource: 'recording',
					operation: 'getAll',
					returnAll: false,
					limit: 2,
					options: { output: 'raw' },
				},
			],
			http,
		);
		expect(sent(http).qs).toMatchObject({ page: 1, limit: 2 });
		expect(http).toHaveBeenCalledTimes(1);
		expect(items).toHaveLength(2);
	});

	it('simplifies by default', async () => {
		const http = httpMock(
			reply(200, { success: true, data: [recording], pagination: { has_more: false } }),
		);
		const [[item]] = await run(
			[{ resource: 'recording', operation: 'getAll', returnAll: true }],
			http,
		);
		expect(item.json).toMatchObject({
			id: 'rec_1',
			title: 'Team Standup',
			tags: ['1:1s'],
			recorded_by: 'Nathan',
		});
		expect(Object.keys(item.json).length).toBeLessThanOrEqual(13);
	});
});

describe('Recording: Get', () => {
	it('sends the include options and returns the transcript as text when simplified', async () => {
		const http = httpMock(reply(200, { success: true, data: recording }));
		const [[item]] = await run(
			[
				{
					resource: 'recording',
					operation: 'get',
					recordingId: rl('rec_1'),
					options: {
						includeTranscript: true,
						includeSummarizations: false,
						summarizationId: 'sum_1',
					},
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({
			method: 'GET',
			url: `${BASE}/public/recordings/rec_1`,
			qs: { include_transcript: true, include_summarizations: false, summarization_id: 'sum_1' },
		});
		expect(item.json.transcript).toBe("[00:00] Nathan: Let's start.\n[01:05] SPEAKER_01: Sure.");
		expect(item.json.summary).toBe('## Key Decisions');
		expect(item.json.action_items).toEqual([
			{
				id: 'a1',
				title: 'Ship v2',
				assignee: 'Nathan',
				dueDate: '2026-02-20',
				priority: 'P1',
				status: 'TODO',
			},
		]);
	});

	it('returns the raw record when asked', async () => {
		const http = httpMock(reply(200, { success: true, data: recording }));
		const [[item]] = await run(
			[
				{
					resource: 'recording',
					operation: 'get',
					recordingId: rl('rec_1'),
					options: { output: 'raw' },
				},
			],
			http,
		);
		expect(item.json).toEqual(recording);
	});

	it('encodes the ID and refuses an empty one', async () => {
		const http = httpMock(reply(200, { success: true, data: {} }));
		await run([{ resource: 'recording', operation: 'get', recordingId: rl('a/b') }], http);
		expect(sent(http).url).toBe(`${BASE}/public/recordings/a%2Fb`);
		await expect(
			run([{ resource: 'recording', operation: 'get', recordingId: rl(' ') }], httpMock()),
		).rejects.toBeInstanceOf(NodeOperationError);
		await expect(
			run([{ resource: 'recording', operation: 'get', recordingId: rl('..') }], httpMock()),
		).rejects.toBeInstanceOf(NodeOperationError);
	});

	it('turns a 404 into a NodeApiError with the item', async () => {
		const http = httpMock(
			reply(404, {
				success: false,
				data: null,
				error: 'recording not found',
				error_code: 'NOT_FOUND',
			}),
		);
		const error = await run(
			[{ resource: 'recording', operation: 'get', recordingId: rl('x') }],
			http,
		).catch((e: unknown) => e);
		expect(error).toBeInstanceOf(NodeApiError);
		expect((error as NodeApiError).message).toBe('recording not found [item 0]');
		expect((error as NodeApiError).httpCode).toBe('404');
	});
});

describe('Recording: Get Audio URL', () => {
	it('sends expires_in and returns the data with the recording ID', async () => {
		const http = httpMock(
			reply(200, { success: true, data: { url: 'https://s3.example.com/a.mp3' } }),
		);
		const [[item]] = await run(
			[
				{
					resource: 'recording',
					operation: 'getAudioUrl',
					recordingId: rl('rec_1'),
					options: { expiresIn: 600 },
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({
			method: 'GET',
			url: `${BASE}/public/recordings/rec_1/audio-url`,
			qs: { expires_in: 600 },
		});
		expect(item.json).toEqual({ recording_id: 'rec_1', url: 'https://s3.example.com/a.mp3' });
	});
});

describe('Recording: Create Upload URL', () => {
	it('sends only the fields given, with Pocket names', async () => {
		const http = httpMock(
			reply(200, { success: true, data: { upload_url: 'https://s3.example.com/put' } }),
		);
		await run(
			[
				{
					resource: 'recording',
					operation: 'createUploadUrl',
					additionalFields: {
						title: 'Standup',
						file_name: 'standup.mp3',
						content_type: 'audio/mpeg',
						duration: 90,
						recording_at: '2026-02-17T15:02:00.000Z',
					},
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({
			method: 'POST',
			url: `${BASE}/public/recordings/upload-url`,
		});
		expect(sent(http).body).toEqual({
			title: 'Standup',
			file_name: 'standup.mp3',
			content_type: 'audio/mpeg',
			duration: 90,
			recording_at: '2026-02-17T15:02:00.000Z',
		});
	});

	it('explains that an organization key is refused', async () => {
		const http = httpMock(
			reply(403, { success: false, error: 'organization API keys are not allowed' }),
		);
		const error = await run(
			[{ resource: 'recording', operation: 'createUploadUrl', additionalFields: {} }],
			http,
		).catch((e: unknown) => e);
		expect(error).toBeInstanceOf(NodeApiError);
	});
});

describe('Recording: Search', () => {
	it('sends the query, limit and filters', async () => {
		const http = httpMock(
			reply(200, {
				success: true,
				data: {
					relevantMemories: [
						{ recordingId: 'r1', content: 'a' },
						{ recordingId: 'r2', content: 'b' },
					],
					total: 2,
					timing: 40,
				},
			}),
		);
		const [items] = await run(
			[
				{
					resource: 'recording',
					operation: 'search',
					query: ' launch date ',
					maxResults: 5,
					filters: {
						dateFrom: '2026-02-01T00:00:00.000Z',
						folderIds: ['f1'],
						recordingIds: 'r1, r2',
					},
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({ method: 'POST', url: `${BASE}/public/search` });
		expect(sent(http).body).toEqual({
			query: 'launch date',
			limit: 5,
			filters: {
				dateFrom: '2026-02-01T00:00:00.000Z',
				folderIds: ['f1'],
				recordingIds: ['r1', 'r2'],
			},
		});
		expect(items).toHaveLength(2);
	});

	it('refuses an empty query before calling Pocket', async () => {
		const http = httpMock();
		await expect(
			run([{ resource: 'recording', operation: 'search', query: '  ' }], http),
		).rejects.toBeInstanceOf(NodeOperationError);
		expect(http).not.toHaveBeenCalled();
	});
});
