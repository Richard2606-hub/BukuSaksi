import OpenAI from "openai";

// ILMU API is OpenAI-compatible. Keys live only in server env, never in the repo.
export const ILMU_BASE_URL = process.env.ILMU_API_BASE_URL ?? "https://api.ilmu.ai/v1";
export const MODEL_VISION = process.env.ILMU_VISION_MODEL ?? "ilmu-vision-v1.3";
export const MODEL_MINI = process.env.ILMU_MINI_MODEL ?? "ilmu-mini-v3.3";
export const MODEL_FLAGSHIP = process.env.ILMU_FLAGSHIP_MODEL ?? "ilmu-v3.1";

export function ilmuAvailable(): boolean {
  return Boolean(process.env.ILMU_API_KEY);
}

let client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.ILMU_API_KEY,
      baseURL: ILMU_BASE_URL,
      // Next's patched fetch caches POSTs unless told not to; ILMU calls must always go through.
      fetchOptions: { cache: "no-store" },
    });
  }
  return client;
}

// Every call returns JSON matching a schema; failed parses retry once, then caller falls back to manual entry.
export async function ilmuJson<T>(opts: {
  model: string;
  system: string;
  user: string;
  imageBase64?: string;
  validate: (raw: string) => T;
}): Promise<T> {
  const openai = getClient();
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: opts.system },
  ];
  if (opts.imageBase64) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: opts.user },
        {
          type: "image_url",
          image_url: { url: `data:image/jpeg;base64,${opts.imageBase64}` },
        },
      ],
    });
  } else {
    messages.push({ role: "user", content: opts.user });
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await openai.chat.completions.create({
      model: opts.model,
      messages,
      temperature: 0,
      response_format: { type: "json_object" },
    });
    const raw = res.choices[0]?.message?.content ?? "";
    try {
      return opts.validate(raw);
    } catch {
      if (attempt === 1) throw new Error("ILMU output failed schema validation twice");
    }
  }
  throw new Error("unreachable");
}
