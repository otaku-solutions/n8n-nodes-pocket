import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	maxResults,
	requireId,
	returnAllAndLimit,
	type ResourceModule,
} from '../shared/descriptions';
import { pathSegment, pocketApiRequest, pocketApiRequestPages } from '../shared/transport';

const RESOURCE = 'user';
const show = (operation: string[]) => ({ show: { resource: [RESOURCE], operation } });

const operations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [RESOURCE] } },
	options: [
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many users',
			description: 'List the active members of your organization (organization key only)',
		},
		{
			name: 'Get Settings',
			value: 'getSettings',
			action: 'Get a user settings bundle',
			description:
				"Retrieve a member's Pocket settings, notifications and, if asked, profile, preferences and tags",
		},
		{
			name: 'Update Settings',
			value: 'updateSettings',
			action: 'Update a user settings bundle',
			description: "Change a member's settings, notifications, profile or learned preferences",
		},
	],
	default: 'getAll',
};

const userLocator: INodeProperties = {
	displayName: 'User',
	name: 'userId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The organization member',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchUsers', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. usr_001',
		},
	],
};

const fields: INodeProperties[] = [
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
				displayName: 'Search',
				name: 'q',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan@example.com',
				description: 'Only members whose email or display name contains this text (any case)',
			},
		],
	},

	// Get Settings, Update Settings
	{ ...userLocator, displayOptions: show(['getSettings', 'updateSettings']) },

	// Get Settings
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['getSettings']),
		options: [
			{
				displayName: 'Include Notifications',
				name: 'includeNotifications',
				type: 'boolean',
				default: true,
				description: "Whether to include the member's notification settings",
			},
			{
				displayName: 'Include Sections',
				name: 'include',
				type: 'multiOptions',
				default: [],
				options: [
					{
						name: 'Preferences',
						value: 'preferences',
						description: 'Learned summary preferences (all pages)',
					},
					{
						name: 'Profile',
						value: 'profile',
						description: 'The Markdown profile Pocket keeps about the member',
					},
					{ name: 'Tags', value: 'tags', description: "The member's tags" },
				],
				description: 'Extra sections to return. Pocket leaves them out unless asked.',
			},
		],
	},

	// Update Settings
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show(['updateSettings']),
		options: [
			{
				displayName: 'Auto Transcription',
				name: 'auto_transcription',
				type: 'boolean',
				default: true,
				description: 'Whether Pocket transcribes new recordings automatically',
			},
			{
				displayName: 'Conversation Language',
				name: 'conversation_language',
				type: 'string',
				default: '',
				placeholder: 'e.g. English (US)',
			},
			{
				displayName: 'Highlight Time',
				name: 'highlight_time',
				type: 'string',
				default: '',
				placeholder: 'e.g. 22:00',
				description: 'Time of day for the daily highlight notification (HH:MM)',
			},
			{
				displayName: 'Profile',
				name: 'profile',
				type: 'string',
				typeOptions: { rows: 6 },
				default: '',
				description:
					'Replaces the Markdown profile Pocket uses when it writes summaries for this member (up to 100,000 characters)',
			},
			{
				displayName: 'Reminder Notifications',
				name: 'reminder_notifications_enabled',
				type: 'boolean',
				default: true,
				description: 'Whether the member gets reminder notifications',
			},
			{
				displayName: 'Summary Model',
				name: 'selected_model',
				type: 'string',
				default: '',
				placeholder: 'e.g. gemini35Flash',
				description:
					'AI model for summaries. Pocket falls back to its default for a name it does not know.',
			},
			{
				displayName: 'Summary Template',
				name: 'selected_theme',
				type: 'string',
				default: '',
				placeholder: 'e.g. executive_summary',
				description: 'Default summary template (theme) ID',
			},
		],
	},
	{
		displayName: 'Preference Changes',
		name: 'preferences',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Preference Change',
		default: {},
		displayOptions: show(['updateSettings']),
		description: 'Create, update or delete learned summary preferences',
		options: [
			{
				displayName: 'Create',
				name: 'create',
				values: [
					{
						displayName: 'Command',
						name: 'command',
						type: 'string',
						default: '',
						placeholder: 'e.g. Add follow-ups',
					},
					{
						displayName: 'Command Type',
						name: 'command_type',
						type: 'string',
						default: 'manual',
						placeholder: 'e.g. manual',
					},
					{
						displayName: 'Metadata (JSON)',
						name: 'metadata',
						type: 'json',
						default: '{}',
						description:
							'Optional extra fields to store on the preference. Pocket adds its own audit fields to it.',
					},
					{
						displayName: 'Preference',
						name: 'preference_content',
						type: 'string',
						default: '',
						placeholder: 'e.g. Always include explicit follow-ups.',
					},
				],
			},
			{
				displayName: 'Update',
				name: 'update',
				values: [
					{
						displayName: 'Command',
						name: 'command',
						type: 'string',
						default: '',
						description: 'New command text. Leave empty to keep the current one.',
					},
					{
						displayName: 'Command Type',
						name: 'command_type',
						type: 'string',
						default: '',
						placeholder: 'e.g. manual',
						description: 'New command type. Leave empty to keep the current one.',
					},
					{
						displayName: 'Metadata (JSON)',
						name: 'metadata',
						type: 'json',
						default: '{}',
						description:
							'Optional extra fields to store on the preference. Pocket adds its own audit fields to it.',
					},
					{
						displayName: 'Preference',
						name: 'preference_content',
						type: 'string',
						default: '',
						description: 'New preference text. Leave empty to keep the current one.',
					},
					{
						displayName: 'Preference ID',
						name: 'id',
						type: 'string',
						default: '',
						placeholder: 'e.g. pref_005',
					},
				],
			},
			{
				displayName: 'Delete',
				name: 'delete',
				values: [
					{
						displayName: 'Preference ID',
						name: 'id',
						type: 'string',
						default: '',
						placeholder: 'e.g. pref_006',
					},
				],
			},
		],
	},
];

const SETTINGS_KEYS = [
	'selected_theme',
	'selected_model',
	'conversation_language',
	'auto_transcription',
];
const NOTIFICATION_KEYS = ['highlight_time', 'reminder_notifications_enabled'];

/** A preference's Metadata (JSON) field as an object, or undefined when it is empty. */
function metadataObject(value: unknown, fail: (message: string) => never): IDataObject | undefined {
	let parsed: unknown = value;
	if (typeof value === 'string') {
		if (value.trim() === '') return undefined;
		try {
			parsed = JSON.parse(value);
		} catch {
			return fail('Preference Metadata must be a JSON object');
		}
	}
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
		if (parsed === undefined) return undefined;
		return fail('Preference Metadata must be a JSON object');
	}
	return Object.keys(parsed).length ? (parsed as IDataObject) : undefined;
}

/** Builds the PATCH body: only the sections that have something in them. */
export function settingsPatch(
	updateFields: IDataObject,
	preferences: IDataObject,
	fail: (message: string) => never = (message) => {
		throw new TypeError(message);
	},
): IDataObject {
	const body: IDataObject = {};
	const pick = (keys: string[]) => {
		const section: IDataObject = {};
		for (const key of keys) {
			const value = updateFields[key];
			if (value !== undefined && value !== '') section[key] = value;
		}
		return section;
	};
	const settings = pick(SETTINGS_KEYS);
	if (Object.keys(settings).length) body.settings = settings;
	const notifications = pick(NOTIFICATION_KEYS);
	if (Object.keys(notifications).length) body.notifications = notifications;
	if (typeof updateFields.profile === 'string' && updateFields.profile !== '') {
		body.profile = { profile: updateFields.profile };
	}
	const changes: IDataObject[] = [];
	for (const entry of (preferences.create as IDataObject[] | undefined) ?? []) {
		const change: IDataObject = {
			command: entry.command,
			command_type: entry.command_type,
			preference_content: entry.preference_content,
		};
		const metadata = metadataObject(entry.metadata, fail);
		if (metadata) change.metadata = metadata;
		changes.push(change);
	}
	for (const entry of (preferences.update as IDataObject[] | undefined) ?? []) {
		const change: IDataObject = { id: entry.id };
		for (const key of ['command', 'command_type', 'preference_content']) {
			if (typeof entry[key] === 'string' && entry[key] !== '') change[key] = entry[key];
		}
		const metadata = metadataObject(entry.metadata, fail);
		if (metadata) change.metadata = metadata;
		changes.push(change);
	}
	for (const entry of (preferences.delete as IDataObject[] | undefined) ?? []) {
		changes.push({ id: entry.id, delete: true });
	}
	if (changes.length) body.preferences = changes;
	return body;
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
		if (filters.q) qs.q = filters.q;
		return await pocketApiRequestPages.call(
			this,
			'/public/users',
			qs,
			100,
			maxResults(this, itemIndex),
			context,
		);
	}

	if (operation === 'getSettings') {
		const id = requireId(this, 'userId', 'User', itemIndex);
		const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
		const include = (options.include as string[] | undefined) ?? [];
		const qs: IDataObject = {};
		if (include.length) qs.include = include.join(',');
		if (options.includeNotifications === false) qs.include_notifications = false;
		const path = `/public/users/${pathSegment(id)}/settings`;
		if (!include.includes('preferences')) {
			const envelope = await pocketApiRequest.call(this, 'GET', path, qs, undefined, context);
			return (envelope.data ?? {}) as IDataObject;
		}
		// Preferences are paged inside the bundle (preferences_page, preferences_limit up to 200).
		// Read every page and return them as one list.
		const preferences: IDataObject[] = [];
		let bundle: IDataObject = {};
		for (let page = 1; ; page++) {
			const envelope = await pocketApiRequest.call(
				this,
				'GET',
				path,
				{ ...qs, preferences_page: page, preferences_limit: 200 },
				undefined,
				context,
			);
			const data = (envelope.data ?? {}) as IDataObject;
			if (page === 1) bundle = data;
			const section = (data.preferences ?? {}) as IDataObject;
			const rows = Array.isArray(section.data) ? (section.data as IDataObject[]) : [];
			preferences.push(...rows);
			const pagination = (section.pagination ?? {}) as IDataObject;
			if (!pagination.has_more || rows.length === 0) break;
		}
		return { ...bundle, preferences };
	}

	if (operation === 'updateSettings') {
		const id = requireId(this, 'userId', 'User', itemIndex);
		const updateFields = this.getNodeParameter('updateFields', itemIndex, {}) as IDataObject;
		const preferences = this.getNodeParameter('preferences', itemIndex, {}) as IDataObject;
		const body = settingsPatch(updateFields, preferences, (message) => {
			throw new NodeOperationError(this.getNode(), message, { itemIndex });
		});
		if (Object.keys(body).length === 0) {
			throw new NodeOperationError(this.getNode(), `Nothing to update [item ${itemIndex}]`, {
				description: "Add at least one field under 'Update Fields' or 'Preference Changes'.",
				itemIndex,
			});
		}
		const envelope = await pocketApiRequest.call(
			this,
			'PATCH',
			`/public/users/${pathSegment(id)}/settings`,
			{},
			body,
			context,
		);
		const result: IDataObject = { user_id: id };
		for (const [key, value] of Object.entries(envelope)) result[key] = value as IDataObject;
		return result;
	}

	throw new NodeOperationError(this.getNode(), `The operation '${operation}' isn't supported`, {
		itemIndex,
	});
}

export const user: ResourceModule = { operations, fields, execute };
