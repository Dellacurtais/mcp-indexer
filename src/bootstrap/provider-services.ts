import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { ManageSettings } from '../application/configuration/manage-settings.js';
import { InspectBedrock } from '../application/providers/bedrock-diagnostics.js';
import { CopilotAccess } from '../application/providers/copilot-access.js';
import { CopilotDeviceLogin } from '../application/providers/copilot-device-login.js';
import { ManageCopilotAccount } from '../application/providers/manage-copilot-account.js';
import { RuntimeEnvironmentSettings } from '../adapters/outbound/config/runtime-environment-settings.js';
import { ProviderApiTransport } from '../adapters/outbound/llm/api/api-transport.js';
import { ApiModelCatalog } from '../adapters/outbound/llm/api/model-catalog.js';
import { createChatGptAccount } from './chatgpt-provider.js';
import { DotenvSettingsFile } from '../adapters/outbound/config/dotenv-settings-file.js';
import { INHERITED_SETTINGS } from '../adapters/outbound/config/constants/startup-environment.js';
import { mcpDataDir } from '../adapters/outbound/config/utils/data-directory.js';
import { BedrockModelGateway } from '../adapters/outbound/llm/bedrock/bedrock-model-gateway.js';
import { GithubCopilotAuthorization } from '../adapters/outbound/llm/copilot/github-authorization.js';
import { GithubCopilotModels } from '../adapters/outbound/llm/copilot/copilot-model-directory.js';
import { SqliteCopilotAccount } from '../adapters/outbound/sqlite/copilot-account-repository.js';
import { DEFAULT_BEDROCK_REGION } from '../domain/providers/constants/bedrock.js';
import { withProviderStore } from './utils/with-provider-store.js';

export function createCopilotServices() {
  const repository = new SqliteCopilotAccount(withProviderStore);
  const github = new GithubCopilotAuthorization();
  const login = new CopilotDeviceLogin(github, repository, randomUUID);
  const access = new CopilotAccess(repository, github);
  const account = new ManageCopilotAccount(repository, access, new GithubCopilotModels(), () =>
    login.cancelAll(),
  );
  return { login, account };
}

export function createProviderServices() {
  const file = new DotenvSettingsFile(join(mcpDataDir(), '.env'), INHERITED_SETTINGS);
  const settings = new RuntimeEnvironmentSettings(file, INHERITED_SETTINGS, process.env);
  const gateway = new BedrockModelGateway();
  return {
    settings: new ManageSettings(settings, gateway),
    bedrock: new InspectBedrock(settings, gateway, process.env.AWS_DEFAULT_REGION || DEFAULT_BEDROCK_REGION),
    catalog: new ApiModelCatalog((provider) => new ProviderApiTransport(provider)),
    chatgpt: createChatGptAccount(),
    ...createCopilotServices(),
  };
}
