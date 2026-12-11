import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { OUTPUT_RAW, OUTPUT_SIMPLIFIED } from './output';

/** What a resource module gives the node: its operation picker, its fields and how to run them. */
export interface ResourceModule {
	operations: INodeProperties;
	fields: INodeProperties[];
	execute(this: IExecuteFunctions, operation: string, itemIndex: number): Promise<IDataObject | IDataObject[]>;
}

/** Return All and Limit for a Get Many operation. */
export function returnAllAndLimit(resource: string, operation: string, maxValue: number): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: { show: { resource: [resource], operation: [operation] } },
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1, maxValue },
			default: 50,
			description: 'Max number of results to return',
			displayOptions: { show: { resource: [resource], operation: [operation], returnAll: [false] } },
		},
	];
}

/** The 'Output' option for records with more than ten fields. */
export const outputOption: INodeProperties = {
	displayName: 'Output',
	name: 'output',
	type: 'options',
	default: OUTPUT_SIMPLIFIED,
	options: [
		{
			name: 'Raw',
			value: OUTPUT_RAW,
			description: 'Every field Pocket returns',
		},
		{
			name: 'Simplified',
			value: OUTPUT_SIMPLIFIED,
			description:
				'The most used fields, with the transcript as text and the summary as Markdown. Good for AI agents.',
		},
	],
	description: 'Whether to return a simplified version of the response instead of the raw data',
};

/** Reads 'Return All' and 'Limit' as the `max` that `pocketApiRequestPages` takes (0 = all). */
export function maxResults(ctx: IExecuteFunctions, itemIndex: number): number {
	const returnAll = ctx.getNodeParameter('returnAll', itemIndex, false) as boolean;
	return returnAll ? 0 : (ctx.getNodeParameter('limit', itemIndex, 50) as number);
}

/** Reads a required ID (a resource locator or a string) and checks it can go into a URL path. */
export function requireId(ctx: IExecuteFunctions, name: string, label: string, itemIndex: number): string {
	const value = String(ctx.getNodeParameter(name, itemIndex, '', { extractValue: true }) ?? '').trim();
	if (value === '' || value === '.' || value === '..') {
		throw new NodeOperationError(ctx.getNode(), `'${label}' is empty or not a valid ID [item ${itemIndex}]`, {
			description: `Choose a value from the list, or enter the ID in '${label}'.`,
			itemIndex,
		});
	}
	return value;
}

/** A date or date-time parameter as the UTC calendar day `YYYY-MM-DD`. */
export function utcDay(value: unknown): string {
	const text = String(value ?? '').trim();
	if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
	const date = new Date(text);
	return Number.isNaN(date.getTime()) ? text : date.toISOString().slice(0, 10);
}

/** A date-time parameter as an ISO 8601 string in UTC. Plain dates stay as they are. */
export function isoDate(value: unknown): string {
	const text = String(value ?? '').trim();
	if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
	const date = new Date(text);
	return Number.isNaN(date.getTime()) ? text : date.toISOString();
}

/** Splits a comma-separated list or takes an array, dropping blanks. */
export function idList(value: unknown): string[] {
	const parts = Array.isArray(value) ? value : String(value ?? '').split(',');
	return parts.map((part) => String(part).trim()).filter((part) => part !== '');
}
