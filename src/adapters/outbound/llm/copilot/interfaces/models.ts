export interface CopilotModel {
  id: string;
  name: string;
}

export interface RawModel {
  id?: string;
  name?: string;
  capabilities?: { type?: string };
  model_picker_enabled?: boolean;
  policy?: { state?: string };
}
