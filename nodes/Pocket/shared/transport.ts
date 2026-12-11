import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
} from 'n8n-workflow';
import { pocketApiError, type ErrorContext } from './errors';

export const CREDENTIAL_TYPE = 'pocketApi';
export const BASE_URL = 'https://public.heypocketai.com/api/v1';

type RequestContext = IExecuteFunctions | ILoadOptionsFunctions;

/** Pocket's response envelope (handler.APIResponse). */
export interface PocketEnvelope {
	success?: boolean;
	data?: unknown;
	error?: string;
	error_code?: string;
	pagination?: {
		page?: number;
		limit?: number;
		total?: number;
		total_pages?: number;
		has_more?: boolean;
	};
	[key: string]: unknown;
}

/**
 * The one request helper. `path` starts with `/public`; the credential adds the bearer key.
 * Any answer of 300 or more, or `success: false`, becomes a NodeApiError from `pocketApiError`.
 * Returns the whole envelope, so callers can read `data`, `pagination` or (for the settings
 * PATCH) `applied`.
 */
export async function pocketApiRequest(
	this: RequestContext,
	method: IHttpRequestMethods,
	path: string,
	qs: IDataObject = {},
	body?: IDataObject,
	context: ErrorContext = {},
): Promise<PocketEnvelope> {
	const options: IHttpRequestOptions = {
		method,
		url: `${BASE_URL}${path}`,
		qs,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};
	if (body !== undefined) options.body = body;

	const response = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		CREDENTIAL_TYPE,
		options,
	)) as IN8nHttpFullResponse;

	const envelope = (response.body ?? {}) as PocketEnvelope;
	if (response.statusCode >= 300 || envelope.success === false) {
		throw pocketApiError(this.getNode(), response.statusCode, response.body, context);
	}
	return envelope;
}

/**
 * Reads a page-numbered list (`page` + `limit`, `pagination.has_more`) until `max` records are
 * collected or Pocket says there are no more. `max` of 0 means all.
 */
export async function pocketApiRequestPages(
	this: RequestContext,
	path: string,
	qs: IDataObject,
	pageSize: number,
	max = 0,
	context: ErrorContext = {},
): Promise<IDataObject[]> {
	const records: IDataObject[] = [];
	for (let page = 1; ; page++) {
		const limit = max ? Math.min(pageSize, max - records.length) : pageSize;
		const envelope = await pocketApiRequest.call(this, 'GET', path, { ...qs, page, limit }, undefined, context);
		const data = Array.isArray(envelope.data) ? (envelope.data as IDataObject[]) : [];
		records.push(...data);
		if (max && records.length >= max) return records.slice(0, max);
		if (!envelope.pagination?.has_more || data.length === 0) return records;
	}
}

/** Puts an ID into a URL path segment. Callers check it first with `requireId`. */
export function pathSegment(value: string): string {
	return encodeURIComponent(value);
}
