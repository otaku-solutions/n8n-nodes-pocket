import type { Failure, IDataObject, INode, JsonObject } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export interface ErrorContext {
	itemIndex?: number;
}

function asObject(body: unknown): IDataObject {
	if (body && typeof body === 'object' && !Array.isArray(body)) return body as IDataObject;
	return typeof body === 'string' && body !== '' ? { error: body } : {};
}

function withItem(message: string, itemIndex?: number): string {
	return itemIndex === undefined ? message : `${message} [item ${itemIndex}]`;
}

/**
 * Builds the NodeApiError for a Pocket answer that isn't a success. Pocket answers
 * `{ success: false, data: null, error, error_code }` (handler.APIResponse in Pocket's OpenAPI).
 * The message says what happened; the description says how to fix it (n8n UX guidelines).
 */
export function pocketApiError(
	node: INode,
	statusCode: number,
	responseBody: unknown,
	context: ErrorContext = {},
): NodeApiError {
	const body = asObject(responseBody);
	const vendorMessage = typeof body.error === 'string' ? body.error : '';
	const code = typeof body.error_code === 'string' ? body.error_code : '';
	const { itemIndex } = context;
	const build = (message: string, description: string, failure?: Failure) =>
		new NodeApiError(node, { ...body, httpCode: String(statusCode) } as JsonObject, {
			message: withItem(message, itemIndex),
			description: code ? `${description} (Pocket code ${code})` : description,
			httpCode: String(statusCode),
			itemIndex,
			...(failure ? { failure } : {}),
		});

	if (statusCode === 401) {
		return build(
			"Pocket didn't accept the API key",
			"Check 'API Key' in the credential. Keys start with pk_ and are made in the Pocket app under Settings, Developer, API Keys.",
			{ cause: 'credential-invalid' },
		);
	}

	if (statusCode === 403) {
		if (code === 'USER_KEY_NOT_ALLOWED') {
			return build(
				'This operation needs an organization API key',
				'Member operations work only with an organization key that has the users:read or users:write scope. A personal key (pk_user_...) is refused.',
				{ cause: 'configuration-invalid' },
			);
		}
		if (code === 'INSUFFICIENT_SCOPES') {
			return build(
				"The API key doesn't have the scope this operation needs",
				'Make a key with the scope listed in the README for this operation (for example users:write to update member settings).',
				{ cause: 'configuration-invalid' },
			);
		}
		return build(
			vendorMessage || "The API key isn't allowed to do this",
			'Check the key type and scopes the README lists for this operation. A key also stops working when the member who made it leaves the workspace.',
			{ cause: 'configuration-invalid' },
		);
	}

	if (statusCode === 404) {
		return build(
			vendorMessage || "Pocket couldn't find that",
			'Check the ID in the node parameters. The recording or member may have been deleted, or the key may not be able to read it.',
			{ cause: 'configuration-invalid' },
		);
	}

	if (statusCode === 400 || statusCode === 422) {
		return build(
			vendorMessage || "Pocket didn't accept the data sent",
			'Check the values in the node parameters and run the node again.',
		);
	}

	if (statusCode === 429) {
		return build(
			'Pocket is limiting requests for this API key',
			"Wait a moment and run the node again, or turn on 'Retry On Fail' in the node settings.",
			{ cause: 'rate-limited' },
		);
	}

	if (statusCode >= 500) {
		return build(
			`Pocket couldn't complete the request (HTTP ${statusCode})`,
			'Wait a moment and run the node again. If it keeps happening, contact Pocket support.',
			{ cause: 'temporarily-unavailable' },
		);
	}

	return build(
		vendorMessage || `Pocket answered HTTP ${statusCode}`,
		'Check the node parameters and the credential, then run the node again.',
	);
}
