import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	idList,
	isoDate,
	maxResults,
	outputOption,
	requireId,
	returnAllAndLimit,
	utcDay,
	type ResourceModule,
} from '../shared/descriptions';
import { OUTPUT_RAW, simplifyRecording } from '../shared/output';
import { pathSegment, pocketApiRequest, pocketApiRequestPages } from '../shared/transport';

const RESOURCE = 'recording';
const show = (operation: string[]) => ({ show: { resource: [RESOURCE], operation } });

const recordingLocator: INodeProperties = {
	displayName: 'Recording',
	name: 'recordingId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The recording to use',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchRecordings', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 8f14e45f-ceea-467f-a0e6-1b4c1f0f6a2d',
		},
	],
};

const operations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [RESOURCE] } },
	options: [
		{
			name: 'Create Upload URL',
			value: 'createUploadUrl',
			action: 'Create a recording upload URL',
			description: 'Get a pre-signed address to upload a new audio recording to Pocket',
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get a recording',
			description: 'Retrieve one recording with its transcript and summaries',
		},
		{
			name: 'Get Audio URL',
			value: 'getAudioUrl',
			action: 'Get a recording audio URL',
			description: "Get a temporary download address for a recording's audio",
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many recordings',
			description: 'List recordings, newest first, with optional date and tag filters',
		},
		{
			name: 'Search',
			value: 'search',
			action: 'Search recordings',
			description: 'Find passages in transcripts, summaries and action items that match a question or phrase',
		},
	],
	default: 'getAll',
};

const fields: INodeProperties[] = [
	// Get, Get Audio URL
	{ ...recordingLocator, displayOptions: show(['get', 'getAudioUrl']) },

	// Get Many
	...returnAllAndLimit(RESOURCE, 'getAll', 100),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show(['getAll']),
		options: [
			{
				displayName: 'End Date',
				name: 'endDate',
				type: 'dateTime',
				default: '',
				description: 'Only recordings made on or before this day (UTC, up to 23:59:59)',
			},
			{
				displayName: 'Start Date',
				name: 'startDate',
				type: 'dateTime',
				default: '',
				description: 'Only recordings made on or after this day (UTC, from midnight)',
			},
			{
				displayName: 'Tag Names or IDs',
				name: 'tagIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getTags' },
				default: [],
				description:
					'Only recordings with these tags. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['getAll']),
		options: [outputOption],
	},

	// Get
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['get']),
		options: [
			{
				displayName: 'Include Summaries',
				name: 'includeSummarizations',
				type: 'boolean',
				default: true,
				description: 'Whether to include the summaries Pocket wrote for the recording',
			},
			{
				displayName: 'Include Transcript',
				name: 'includeTranscript',
				type: 'boolean',
				default: true,
				description: 'Whether to include the transcript segments',
			},
			outputOption,
			{
				displayName: 'Summary ID',
				name: 'summarizationId',
				type: 'string',
				default: '',
				placeholder: 'e.g. sum_456',
				description: 'Return only this summary instead of all of them',
			},
		],
	},

	// Get Audio URL
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['getAudioUrl']),
		options: [
			{
				displayName: 'Expires In (Seconds)',
				name: 'expiresIn',
				type: 'number',
				typeOptions: { minValue: 60, maxValue: 86400 },
				default: 3600,
				description: 'How long the address works, from 60 seconds to 24 hours',
			},
		],
	},

	// Create Upload URL
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show(['createUploadUrl']),
		options: [
			{
				displayName: 'Content Type',
				name: 'content_type',
				type: 'string',
				default: '',
				placeholder: 'e.g. audio/mpeg',
				description: 'The MIME type of the audio file you will upload',
			},
			{
				displayName: 'Duration (Seconds)',
				name: 'duration',
				type: 'number',
				typeOptions: { minValue: 0 },
				default: 0,
				description: 'Length of the recording in seconds',
			},
			{
				displayName: 'File Name',
				name: 'file_name',
				type: 'string',
				default: '',
				placeholder: 'e.g. standup.mp3',
			},
			{
				displayName: 'Recorded At',
				name: 'recording_at',
				type: 'dateTime',
				default: '',
				description: 'When the conversation started',
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				placeholder: 'e.g. Team Standup',
			},
		],
	},

	// Search
	{
		displayName: 'Query',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. What did we decide about the launch date?',
		description: 'A question or phrase. Pocket searches by meaning as well as by words.',
		displayOptions: show(['search']),
	},
	{
		displayName: 'Max Results',
		name: 'maxResults',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 20 },
		default: 8,
		description: 'Max number of results to return',
		displayOptions: show(['search']),
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show(['search']),
		options: [
			{
				displayName: 'Folder Names or IDs',
				name: 'folderIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getFolders' },
				default: [],
				description:
					'Only recordings in these folders or spaces. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'From Date',
				name: 'dateFrom',
				type: 'dateTime',
				default: '',
				description: 'Only recordings from this date',
			},
			{
				displayName: 'Recording IDs',
				name: 'recordingIds',
				type: 'string',
				default: '',
				placeholder: 'e.g. rec_abc123, rec_def456',
				description: 'Search only these recordings (comma-separated IDs)',
			},
			{
				displayName: 'To Date',
				name: 'dateTo',
				type: 'dateTime',
				default: '',
				description: 'Only recordings up to this date',
			},
		],
	},
];

function output(ctx: IExecuteFunctions, itemIndex: number, records: IDataObject[]): IDataObject[] {
	const options = ctx.getNodeParameter('options', itemIndex, {}) as IDataObject;
	return options.output === OUTPUT_RAW ? records : records.map(simplifyRecording);
}

async function execute(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const context = { itemIndex };

	if (operation === 'getAll') {
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		const qs: IDataObject = {};
		if (filters.startDate) qs.start_date = utcDay(filters.startDate);
		if (filters.endDate) qs.end_date = utcDay(filters.endDate);
		const tags = idList(filters.tagIds);
		if (tags.length) qs.tag_ids = tags.join(',');
		const records = await pocketApiRequestPages.call(
			this,
			'/public/recordings',
			qs,
			100,
			maxResults(this, itemIndex),
			context,
		);
		return output(this, itemIndex, records);
	}

	if (operation === 'get') {
		const id = requireId(this, 'recordingId', 'Recording', itemIndex);
		const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
		const qs: IDataObject = {};
		if (options.includeTranscript !== undefined) qs.include_transcript = options.includeTranscript;
		if (options.includeSummarizations !== undefined) qs.include_summarizations = options.includeSummarizations;
		if (options.summarizationId) qs.summarization_id = options.summarizationId;
		const envelope = await pocketApiRequest.call(
			this,
			'GET',
			`/public/recordings/${pathSegment(id)}`,
			qs,
			undefined,
			context,
		);
		return output(this, itemIndex, [(envelope.data ?? {}) as IDataObject])[0];
	}

	if (operation === 'getAudioUrl') {
		const id = requireId(this, 'recordingId', 'Recording', itemIndex);
		const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
		const qs: IDataObject = {};
		if (options.expiresIn !== undefined) qs.expires_in = options.expiresIn;
		const envelope = await pocketApiRequest.call(
			this,
			'GET',
			`/public/recordings/${pathSegment(id)}/audio-url`,
			qs,
			undefined,
			context,
		);
		return { recording_id: id, ...asObject(envelope.data) };
	}

	if (operation === 'createUploadUrl') {
		const fields = this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject;
		const body: IDataObject = {};
		for (const key of ['content_type', 'file_name', 'title']) {
			if (fields[key]) body[key] = fields[key];
		}
		if (fields.duration) body.duration = fields.duration;
		if (fields.recording_at) body.recording_at = isoDate(fields.recording_at);
		const envelope = await pocketApiRequest.call(
			this,
			'POST',
			'/public/recordings/upload-url',
			{},
			body,
			context,
		);
		return asObject(envelope.data);
	}

	if (operation === 'search') {
		const query = String(this.getNodeParameter('query', itemIndex, '')).trim();
		if (!query) {
			throw new NodeOperationError(this.getNode(), `'Query' is empty [item ${itemIndex}]`, {
				description: 'Enter a question or phrase to search for.',
				itemIndex,
			});
		}
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		const body: IDataObject = { query, limit: this.getNodeParameter('maxResults', itemIndex, 8) };
		const searchFilters: IDataObject = {};
		if (filters.dateFrom) searchFilters.dateFrom = isoDate(filters.dateFrom);
		if (filters.dateTo) searchFilters.dateTo = isoDate(filters.dateTo);
		const folderIds = idList(filters.folderIds);
		if (folderIds.length) searchFilters.folderIds = folderIds;
		const recordingIds = idList(filters.recordingIds);
		if (recordingIds.length) searchFilters.recordingIds = recordingIds;
		if (Object.keys(searchFilters).length) body.filters = searchFilters;
		const envelope = await pocketApiRequest.call(this, 'POST', '/public/search', {}, body, context);
		return searchResults(envelope.data);
	}

	throw new NodeOperationError(this.getNode(), `The operation '${operation}' isn't supported`, { itemIndex });
}

function asObject(value: unknown): IDataObject {
	if (value && typeof value === 'object' && !Array.isArray(value)) return value as IDataObject;
	return value === undefined || value === null ? {} : { value: value as string };
}

/** One item per search hit. Pocket documents the 200 body only as the generic envelope. */
function searchResults(data: unknown): IDataObject[] {
	if (Array.isArray(data)) return data.map(asObject);
	const object = asObject(data);
	for (const key of ['results', 'hits', 'items']) {
		if (Array.isArray(object[key])) return (object[key] as unknown[]).map(asObject);
	}
	return [object];
}

export const recording: ResourceModule = { operations, fields, execute };
