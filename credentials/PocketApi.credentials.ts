import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PocketApi implements ICredentialType {
	name = 'pocketApi';

	displayName = 'Pocket API';

	icon: Icon = { light: 'file:../icons/pocket.svg', dark: 'file:../icons/pocket.dark.svg' };

	documentationUrl = 'https://github.com/otaku-solutions/n8n-nodes-pocket#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'e.g. pk_user_...',
			description:
				'A personal key from the Pocket app (Settings, Developer, API Keys), or an organization key. Member operations need an organization key; Create Upload URL needs a personal key with write access.',
		},
		{
			displayName: 'Webhook Signing Secret',
			name: 'webhookSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'Only for the Pocket Trigger. Pocket shows it once, when you add the webhook in the Pocket app (or rotate its secret).',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// The tag list answers for personal and organization keys and needs no write access.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://public.heypocketai.com/api/v1',
			url: '/public/tags',
			method: 'GET',
		},
	};
}
