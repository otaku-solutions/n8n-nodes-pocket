import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { maxResults, returnAllAndLimit, type ResourceModule } from '../shared/descriptions';
import { flattenFolders } from '../shared/output';
import { pocketApiRequest } from '../shared/transport';

const RESOURCE = 'folder';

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
			action: 'Get many folders',
			description: 'List your folders and spaces with their recording counts',
		},
	],
	default: 'getAll',
};

const fields: INodeProperties[] = [
	...returnAllAndLimit(RESOURCE, 'getAll', 1000),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: [RESOURCE], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Keep Tree',
				name: 'keepTree',
				type: 'boolean',
				default: false,
				description:
					'Whether to return one item per top-level space with its folders nested under children, instead of one item per folder',
			},
		],
	},
];

async function execute(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject[]> {
	if (operation !== 'getAll') {
		throw new NodeOperationError(this.getNode(), `The operation '${operation}' isn't supported`, { itemIndex });
	}
	// GET /public/folders returns the whole tree in one answer; Pocket doesn't page it.
	const envelope = await pocketApiRequest.call(this, 'GET', '/public/folders', {}, undefined, { itemIndex });
	const tree = Array.isArray(envelope.data) ? (envelope.data as IDataObject[]) : [];
	const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
	const records = options.keepTree ? tree : flattenFolders(tree);
	const max = maxResults(this, itemIndex);
	return max ? records.slice(0, max) : records;
}

export const folder: ResourceModule = { operations, fields, execute };
