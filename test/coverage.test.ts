import type { INodeProperties } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import routes from '../docs/research/pocket-routes.json';
import { Pocket } from '../nodes/Pocket/Pocket.node';
import { POCKET_EVENTS } from '../nodes/PocketTrigger/webhook';

const properties = new Pocket().description.properties;

/** Every resource/operation pair the node offers. */
function operations(): string[] {
	const pairs: string[] = [];
	for (const property of properties) {
		if (property.name !== 'operation') continue;
		const resource = (property.displayOptions?.show?.resource as string[])[0];
		for (const option of property.options as Array<{ value: string }>) pairs.push(`${resource}.${option.value}`);
	}
	return pairs.sort();
}

describe('coverage of docs/research/pocket-routes.json', () => {
	it('has an operation for every REST route an API key can call, and nothing else', () => {
		const keyRoutes = routes.rest.filter((route) => route.node);
		expect(keyRoutes).toHaveLength(10);
		const expected = keyRoutes.map((route) => `${route.node?.resource}.${route.node?.operation}`).sort();
		expect(operations()).toEqual(expected);
	});

	it('gives a reason for every route and tool the node leaves out', () => {
		for (const route of [...routes.rest, ...routes.mcp]) {
			if (!route.node) expect((route as { reason?: string }).reason).toBeTruthy();
		}
	});

	it('lets the trigger choose every webhook event Pocket documents', () => {
		expect(POCKET_EVENTS.map((event) => event.value).sort()).toEqual([...routes.webhookEvents].sort());
	});
});

describe('copy rules', () => {
	const all: INodeProperties[] = [];
	const walk = (list: INodeProperties[]) => {
		for (const property of list) {
			all.push(property);
			const nested = (property.options ?? []) as Array<INodeProperties | { values?: INodeProperties[] }>;
			for (const option of nested) {
				if ('type' in option) walk([option as INodeProperties]);
				if ('values' in option && option.values) walk(option.values);
			}
		}
	};
	walk(properties);

	it('starts every boolean description with "Whether"', () => {
		for (const property of all.filter((p) => p.type === 'boolean')) {
			expect(property.description, property.name).toMatch(/^Whether /);
		}
	});

	it('starts every placeholder with "e.g." outside collections', () => {
		for (const property of all) {
			if (property.placeholder && !['collection', 'fixedCollection'].includes(property.type)) {
				expect(property.placeholder, property.name).toMatch(/^e\.g\. /);
			}
		}
	});

	it('gives every operation an action and a description', () => {
		for (const property of properties.filter((p) => p.name === 'operation')) {
			for (const option of property.options as Array<{ action?: string; description?: string }>) {
				expect(option.action).toBeTruthy();
				expect(option.description).toBeTruthy();
			}
		}
	});
});
