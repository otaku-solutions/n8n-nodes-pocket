import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { actionItemsOf, POCKET_EVENTS, verifySignature } from './webhook';

export class PocketTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Pocket Trigger',
		name: 'pocketTrigger',
		icon: { light: 'file:../../icons/pocket.svg', dark: 'file:../../icons/pocket.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when Pocket finishes a transcript or summary, a recording changes, and more',
		defaults: {
			name: 'Pocket Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'pocketApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Trigger On',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: POCKET_EVENTS,
				default: ['summary.completed'],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Output',
						name: 'output',
						type: 'options',
						default: 'payload',
						options: [
							{
								name: 'Full Payload',
								value: 'payload',
								description: 'One item per delivery, as Pocket sent it',
							},
							{
								name: 'One Item per Action Item',
								value: 'actionItems',
								description:
									'One item for each action item in the summaries, with the recording and user attached. Deliveries without action items start nothing.',
							},
						],
					},
					{
						displayName: 'Verify Signature',
						name: 'verifySignature',
						type: 'boolean',
						default: true,
						description:
							"Whether to refuse deliveries whose X-HeyPocket-Signature doesn't match the credential's 'Webhook Signing Secret'. Turn off only for old Pocket webhooks that have no secret.",
					},
				],
			},
		],
	};

	// Pocket has no API for personal webhooks: they are added by hand in the Pocket app, and the
	// organization webhook routes need a signed-in user's token, not an API key. So there is nothing
	// to register or remove. create() checks the setup instead, so a missing secret shows when the
	// workflow is activated rather than as refused deliveries later.
	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const options = this.getNodeParameter('options', {}) as IDataObject;
				if (options.verifySignature === false) return true;
				const credentials = await this.getCredentials('pocketApi');
				if (!credentials.webhookSecret) {
					throw new NodeOperationError(this.getNode(), "The credential has no 'Webhook Signing Secret'", {
						description:
							"Copy the signing secret Pocket showed when you added the webhook into the credential's 'Webhook Signing Secret'. If it's lost, rotate the secret in the Pocket app.",
					});
				}
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const options = this.getNodeParameter('options', {}) as IDataObject;
		const raw = (req as { rawBody?: Buffer }).rawBody;
		const rawBody = raw ? raw.toString('utf8') : JSON.stringify(req.body ?? {});

		if (options.verifySignature !== false) {
			const credentials = await this.getCredentials('pocketApi');
			const secret = String(credentials.webhookSecret ?? '');
			// The signature covers the exact bytes Pocket sent; without the raw body it can't be checked.
			if (!raw || !verifySignature(secret, req.headers, rawBody)) {
				const res = this.getResponseObject();
				res.status(401).json({ message: 'The webhook signature does not match' });
				return { noWebhookResponse: true };
			}
		}

		const payload = (raw ? JSON.parse(rawBody) : (req.body ?? {})) as IDataObject;
		const events = this.getNodeParameter('events', []) as string[];
		// Pocket sends every event to the URL. Answer 200 to the ones not chosen and start nothing.
		if (!events.includes(String(payload.event))) return {};

		const records = options.output === 'actionItems' ? actionItemsOf(payload) : [payload];
		if (records.length === 0) return {};
		return { workflowData: [this.helpers.returnJsonArray(records)] };
	}
}
