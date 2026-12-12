import type { IDataObject } from 'n8n-workflow';

/** Output choices for operations that return records with more than ten fields. */
export const OUTPUT_SIMPLIFIED = 'simplified';
export const OUTPUT_RAW = 'raw';

function obj(value: unknown): IDataObject | undefined {
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as IDataObject)
		: undefined;
}

/**
 * The transcript as plain text, one line per segment: `[mm:ss] Speaker: text`. Uses the speaker's
 * name when Pocket has one, else the raw label (SPEAKER_00).
 */
export function transcriptText(transcript: unknown): string | undefined {
	const segments = Array.isArray(transcript)
		? transcript
		: Array.isArray(obj(transcript)?.segments)
			? (obj(transcript)?.segments as unknown[])
			: undefined;
	if (!segments) return undefined;
	return segments
		.map((segment) => {
			const s = obj(segment) ?? {};
			const start = Number(s.start ?? 0);
			const minutes = Math.floor(start / 60);
			const seconds = Math.floor(start % 60);
			const stamp = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
			const who = (s.speakerName as string) || (s.speaker as string) || 'Speaker';
			return `[${stamp}] ${who}: ${String(s.text ?? '').trim()}`;
		})
		.join('\n');
}

/**
 * Pocket keys summarizations by summarization ID: `{ <id>: { v2: { summary, actionItems } } }`.
 * The REST API lists action items in `actionItems.actions[]` (checked live 2026-12-12); the
 * webhook docs show `actionItems.actionItems[]`. Both are read. Returns the summary markdown
 * and the action items of every summary.
 */
/** Action items of one summary: `actions[]` (REST) or `actionItems[]` (webhook docs). */
export function actionItemList(actionItems: unknown): IDataObject[] {
	const container = obj(actionItems);
	const list = container?.actions ?? container?.actionItems;
	if (!Array.isArray(list)) return [];
	return list.map((item) => obj(item)).filter((item): item is IDataObject => item !== undefined);
}

export function summaryParts(summarizations: unknown): {
	summary?: string;
	actionItems?: IDataObject[];
} {
	const all = obj(summarizations);
	if (!all) return {};
	const summaries: string[] = [];
	const actionItems: IDataObject[] = [];
	for (const entry of Object.values(all)) {
		const v2 = obj(obj(entry)?.v2);
		if (!v2) continue;
		const markdown = obj(v2.summary)?.markdown;
		if (typeof markdown === 'string' && markdown !== '') summaries.push(markdown);
		for (const item of actionItemList(v2.actionItems)) {
			actionItems.push({
				id: item.id,
				title: item.title ?? item.label,
				assignee: item.assignee,
				dueDate: item.dueDate,
				priority: item.priority,
				status: item.status,
			});
		}
	}
	return {
		...(summaries.length ? { summary: summaries.join('\n\n') } : {}),
		...(actionItems.length ? { actionItems } : {}),
	};
}

/**
 * A recording cut to the fields people use most: ID, title, start time, length, language,
 * state, folder, tag names, who recorded it, and (on Get) the summary, action items and
 * transcript as text.
 */
export function simplifyRecording(recording: IDataObject): IDataObject {
	const tags = Array.isArray(recording.tags)
		? (recording.tags as IDataObject[]).map((tag) => tag.name).filter((name) => name !== undefined)
		: [];
	const recordedBy = obj(recording.recorded_by);
	const out: IDataObject = {
		id: recording.id,
		title: recording.title,
		recording_at: recording.recording_at,
		duration: recording.duration,
		language: recording.language,
		state: recording.state,
		folder_id: recording.folder_id,
		tags,
		recorded_by: recordedBy?.display_name ?? recordedBy?.email,
	};
	const { summary, actionItems } = summaryParts(recording.summarizations);
	if (summary !== undefined) out.summary = summary;
	if (actionItems !== undefined) out.action_items = actionItems;
	const transcript = transcriptText(recording.transcript);
	if (transcript !== undefined) out.transcript = transcript;
	return out;
}

/** One item per folder or space, depth first, without the `children` arrays. */
export function flattenFolders(folders: IDataObject[], depth = 0): IDataObject[] {
	const out: IDataObject[] = [];
	for (const folder of folders) {
		const { children, ...rest } = folder;
		out.push({ ...rest, depth });
		if (Array.isArray(children)) out.push(...flattenFolders(children as IDataObject[], depth + 1));
	}
	return out;
}
