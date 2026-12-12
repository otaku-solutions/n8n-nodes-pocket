import { createHmac, timingSafeEqual } from 'crypto';
import type { IDataObject, INodePropertyOptions } from 'n8n-workflow';
import { actionItemList } from '../Pocket/shared/output';

/** Every event Pocket's webhook docs list (docs/api/webhooks), plus the two seen on organization webhooks. */
export const POCKET_EVENTS: INodePropertyOptions[] = [
	{
		name: 'Action Items Regenerated',
		value: 'action_items.regenerated',
		description: 'Action items were made again',
	},
	{
		name: 'Action Items Updated',
		value: 'action_items.updated',
		description: 'A user edited or completed an action item',
	},
	{ name: 'Mind Map Completed', value: 'mind_map.completed', description: 'The mind map is ready' },
	{
		name: 'Recording Created',
		value: 'recording.created',
		description: 'A recording was made or uploaded',
	},
	{ name: 'Recording Deleted', value: 'recording.deleted', description: 'A recording was deleted' },
	{
		name: 'Recording Merged',
		value: 'recording.merged',
		description: 'Two or more recordings were merged',
	},
	{
		name: 'Recording Shared',
		value: 'recording.shared',
		description: "A recording was shared where an organization webhook couldn't read it before",
	},
	{
		name: 'Speakers Labeled',
		value: 'speakers.labeled',
		description: 'Pocket put a name on at least one speaker',
	},
	{
		name: 'Summary Completed',
		value: 'summary.completed',
		description: 'All processing is done: summary, action items, tags and the rest',
	},
	{
		name: 'Summary Regenerated',
		value: 'summary.regenerated',
		description: 'The whole summary package was made again',
	},
	{
		name: 'Summary Updated',
		value: 'summary.updated',
		description: 'The summary text was made again',
	},
	{
		name: 'Test',
		value: 'test',
		description: "Pocket's sample payload from an organization webhook test",
	},
	{
		name: 'Transcript Edited',
		value: 'transcript.edited',
		description: 'A user edited transcript text or speaker labels',
	},
	{
		name: 'Transcription Completed',
		value: 'transcription.completed',
		description: 'The transcript is ready',
	},
	{
		name: 'Translation Completed',
		value: 'translation.completed',
		description: 'The translation is ready',
	},
];

export const MAX_AGE_MS = 5 * 60 * 1000;

type Headers = Record<string, string | string[] | undefined>;

function header(headers: Headers, name: string): string | undefined {
	const value = headers[name];
	return Array.isArray(value) ? value[0] : value;
}

/**
 * Checks a delivery from Pocket: `X-HeyPocket-Signature` is the hex HMAC-SHA256 of
 * `{X-HeyPocket-Timestamp}.{raw body}` keyed by the webhook's signing secret. The timestamp is
 * Unix milliseconds; one more than five minutes away from now is refused, so an old delivery
 * can't be replayed.
 */
export function verifySignature(
	secret: string,
	headers: Headers,
	rawBody: string,
	nowMs = Date.now(),
): boolean {
	const timestamp = header(headers, 'x-heypocket-timestamp');
	const signature = header(headers, 'x-heypocket-signature');
	if (!secret || !timestamp || !signature) return false;
	const sentAt = Number(timestamp);
	if (!Number.isFinite(sentAt) || Math.abs(nowMs - sentAt) > MAX_AGE_MS) return false;
	const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
	const given = signature.trim().toLowerCase();
	return (
		given.length === expected.length && timingSafeEqual(Buffer.from(expected), Buffer.from(given))
	);
}

function obj(value: unknown): IDataObject | undefined {
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as IDataObject)
		: undefined;
}

/**
 * One item per action item in the payload's summaries
 * (`summarizations.<id>.v2.actionItems`, as `actionItems[]` in the webhook docs or `actions[]` as the
 * REST API sends it), each with the event, recording and user.
 */
export function actionItemsOf(payload: IDataObject): IDataObject[] {
	const items: IDataObject[] = [];
	const summarizations = obj(payload.summarizations) ?? {};
	for (const [summarizationId, entry] of Object.entries(summarizations)) {
		for (const item of actionItemList(obj(obj(entry)?.v2)?.actionItems)) {
			items.push({
				...item,
				summarizationId,
				event: payload.event,
				timestamp: payload.timestamp,
				recording: payload.recording,
				user: payload.user,
				...(payload.organization ? { organization: payload.organization } : {}),
			});
		}
	}
	return items;
}
