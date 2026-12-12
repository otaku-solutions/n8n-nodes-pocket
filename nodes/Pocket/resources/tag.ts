import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { maxResults, returnAllAndLimit, type ResourceModule } from '../shared/descriptions';
import { pocketApiRequest } from '../shared/transport';

const RESOURCE = 'tag';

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
			action: 'Get many tags',
			description: 'List many tags with how many recordings use each',
		},
	],
	default: 'getAll',
};

const fields: INodeProperties[] = [...returnAllAndLimit(RESOURCE, 'getAll', 1000)];

async function execute(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject[]> {
	if (operation !== 'getAll') {
		throw new NodeOperationError(this.getNode(), `The operation '${operation}' isn't supported`, { itemIndex });
	}
	// GET /public/tags returns every tag in one answer; Pocket doesn't page it.
	const envelope = await pocketApiRequest.call(this, 'GET', '/public/tags', {}, undefined, { itemIndex });
	const records = Array.isArray(envelope.data) ? (envelope.data as IDataObject[]) : [];
	const max = maxResults(this, itemIndex);
	return max ? records.slice(0, max) : records;
}

export const tag: ResourceModule = { operations, fields, execute };
