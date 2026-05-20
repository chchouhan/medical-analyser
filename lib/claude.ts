import "server-only";

type ClaudeMessage = {
  role: "user" | "assistant";
  content: string | Array<Record<string, unknown>>;
};

const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
const CLAUDE_MODELS_API_URL = "https://api.anthropic.com/v1/models";

const getClaudeApiKey = () => process.env.ANTHROPIC_API_KEY ?? "";
const getClaudeModel = () =>
  process.env.ANTHROPIC_MODEL ?? "claude-3-5-sonnet-latest";
const fallbackModels = [
  "claude-3-5-sonnet-20241022",
  "claude-3-5-sonnet-20240620",
  "claude-3-7-sonnet-latest",
  "claude-3-7-sonnet-20250219",
];
const modelsWithoutTemperature = new Set<string>();

const extractText = (content: unknown): string => {
  if (!Array.isArray(content)) return "";
  return content
    .map((item) => {
      const block = item as { type?: string; text?: string };
      return block?.type === "text" ? (block.text ?? "") : "";
    })
    .join("")
    .trim();
};

let cachedAvailableModels: string[] | null = null;

const buildClaudeRequestBody = (
  model: string,
  messages: ClaudeMessage[],
  options?: { maxTokens?: number; system?: string; temperature?: number },
  includeTemperature = true,
) => {
  const body: {
    model: string;
    max_tokens: number;
    system?: string;
    messages: ClaudeMessage[];
    temperature?: number;
  } = {
    model,
    max_tokens: options?.maxTokens ?? 1500,
    system: options?.system,
    messages,
  };

  if (includeTemperature) {
    body.temperature = options?.temperature ?? 0.2;
  }

  return body;
};

const isDeprecatedTemperatureError = (status: number, errText: string) =>
  status === 400 &&
  errText.includes('"type":"invalid_request_error"') &&
  errText.includes("`temperature` is deprecated for this model.");

const fetchAvailableModels = async (apiKey: string) => {
  if (cachedAvailableModels) return cachedAvailableModels;

  const response = await fetch(CLAUDE_MODELS_API_URL, {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
  });

  if (!response.ok) {
    return [];
  }

  const data = (await response.json()) as {
    data?: Array<{ id?: string }>;
  };
  const models =
    data.data
      ?.map((item) => item.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0) ??
    [];

  cachedAvailableModels = models;
  return models;
};

export const callClaude = async (
  messages: ClaudeMessage[],
  options?: { maxTokens?: number; system?: string; temperature?: number },
) => {
  const apiKey = getClaudeApiKey();
  if (!apiKey) {
    throw new Error("Missing ANTHROPIC_API_KEY");
  }

  const availableModels = await fetchAvailableModels(apiKey);
  const preferredModels = [getClaudeModel(), ...fallbackModels].filter(
    (model, index, all) => Boolean(model) && all.indexOf(model) === index,
  );
  const discoveredModels = availableModels.filter(
    (model) => !preferredModels.includes(model),
  );
  const modelsToTry = [...preferredModels, ...discoveredModels];

  let lastError = "Unknown Claude API error";

  for (const model of modelsToTry) {
    const makeRequest = (includeTemperature: boolean) =>
      fetch(CLAUDE_API_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(
          buildClaudeRequestBody(model, messages, options, includeTemperature),
        ),
      });

    const shouldIncludeTemperature = !modelsWithoutTemperature.has(model);
    let response = await makeRequest(shouldIncludeTemperature);

    if (response.ok) {
      const data = (await response.json()) as { content?: unknown };
      return extractText(data.content);
    }

    let errText = await response.text();
    if (shouldIncludeTemperature && isDeprecatedTemperatureError(response.status, errText)) {
      modelsWithoutTemperature.add(model);
      response = await makeRequest(false);

      if (response.ok) {
        const data = (await response.json()) as { content?: unknown };
        return extractText(data.content);
      }

      errText = await response.text();
    }

    lastError = `Claude API failed with model ${model}: ${response.status} ${errText}`;
    const isModelNotFound =
      response.status === 404 &&
      errText.includes('"type":"not_found_error"') &&
      errText.toLowerCase().includes("model");

    if (!isModelNotFound) {
      throw new Error(lastError);
    }
  }

  if (availableModels.length > 0) {
    throw new Error(
      `${lastError}. Available models for this key: ${availableModels.join(", ")}`,
    );
  }

  throw new Error(lastError);
};
