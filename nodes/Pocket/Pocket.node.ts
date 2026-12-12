import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type JsonObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { folder } from './resources/folder';
import { recording } from './resources/recording';
import { tag } from './resources/tag';
import { user } from './resources/user';
import type { ResourceModule } from './shared/descriptions';
import { getFolders, getTags, searchRecordings, searchUsers } from './shared/methods';

const RESOURCES: Record<string, ResourceModule> = { recording, folder, tag, user };

export class Pocket implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Pocket',
		name: 'pocket',
		icon: { light: 'file:../../icons/pocket.svg', dark: 'file:../../icons/pocket.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read Pocket recordings, transcripts and summaries, search them, and manage organization members',
		defaults: {
			name: 'Pocket',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'pocketApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Folder', value: 'folder' },
					{ name: 'Recording', value: 'recording' },
					{ name: 'Tag', value: 'tag' },
					{ name: 'User', value: 'user' },
				],
				default: 'recording',
			},
			recording.operations,
			folder.operations,
			tag.operations,
			user.operations,
			...recording.fields,
			...folder.fields,
			...tag.fields,
			...user.fields,
		],
	};

	methods = {
		listSearch: { searchRecordings, searchUsers },
		loadOptions: { getFolders, getTags },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const module = RESOURCES[resource];
				if (!module) {
					throw new NodeOperationError(this.getNode(), `The resource '${resource}' isn't supported`, { itemIndex });
				}
				const result = await module.execute.call(this, operation, itemIndex);
				const records = (Array.isArray(result) ? result : [result]) as IDataObject[];
				for (const record of records) {
					returnData.push({ json: record, pairedItem: { item: itemIndex } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				// Both constructors hand back an error that is already of their type unchanged.
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
			}
		}

		return [returnData];
	}
}
