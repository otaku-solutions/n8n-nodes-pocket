import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';
import { flattenFolders } from './output';
import { pocketApiRequest } from './transport';

const PAGE_SIZE = 100;

function matches(text: unknown, filter?: string): boolean {
	return !filter || String(text ?? '').toLowerCase().includes(filter.toLowerCase());
}

/** Recordings for the Recording picker, newest first. Pocket has no title filter, so the filter is applied to each page. */
export async function searchRecordings(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = Number(paginationToken ?? 1) || 1;
	const envelope = await pocketApiRequest.call(this, 'GET', '/public/recordings', { page, limit: PAGE_SIZE });
	const records = Array.isArray(envelope.data) ? (envelope.data as IDataObject[]) : [];
	return {
		results: records
			.filter((record) => matches(record.title, filter))
			.map((record) => ({
				name: `${String(record.title ?? record.id)}${record.recording_at ? ` (${String(record.recording_at).slice(0, 10)})` : ''}`,
				value: String(record.id),
			})),
		paginationToken: envelope.pagination?.has_more ? String(page + 1) : undefined,
	};
}

/** Organization members for the User picker. Pocket filters by email or display name (`q`). */
export async function searchUsers(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = Number(paginationToken ?? 1) || 1;
	const qs: IDataObject = { page, limit: PAGE_SIZE };
	if (filter) qs.q = filter;
	const envelope = await pocketApiRequest.call(this, 'GET', '/public/users', qs);
	const users = Array.isArray(envelope.data) ? (envelope.data as IDataObject[]) : [];
	return {
		results: users.map((user) => ({
			name: user.display_name ? `${String(user.display_name)} (${String(user.email)})` : String(user.email ?? user.user_id),
			value: String(user.user_id),
		})),
		paginationToken: envelope.pagination?.has_more ? String(page + 1) : undefined,
	};
}

/** Tags for the tag filters. */
export async function getTags(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const envelope = await pocketApiRequest.call(this, 'GET', '/public/tags');
	const tags = Array.isArray(envelope.data) ? (envelope.data as IDataObject[]) : [];
	return tags
		.map((tag) => ({ name: String(tag.name ?? tag.id), value: String(tag.id) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** Folders and spaces for the folder filters, with their path as the name. */
export async function getFolders(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const envelope = await pocketApiRequest.call(this, 'GET', '/public/folders');
	const tree = Array.isArray(envelope.data) ? (envelope.data as IDataObject[]) : [];
	const names = new Map<string, string>();
	const options: INodePropertyOptions[] = [];
	for (const folder of flattenFolders(tree)) {
		const parent = folder.parent_folder_id ? names.get(String(folder.parent_folder_id)) : undefined;
		const name = parent ? `${parent} / ${String(folder.name)}` : String(folder.name ?? folder.id);
		names.set(String(folder.id), name);
		options.push({ name, value: String(folder.id) });
	}
	return options;
}
