// Small Gemini client shared by the chatbot and the scan reader.
// The key goes in a header, never in the URL, so it does not end up in logs.
const DEFAULT_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];

const geminiConfigured = () => {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key !== 'your_gemini_api_key');
};

const modelsToTry = () =>
  process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL, ...DEFAULT_MODELS] : DEFAULT_MODELS;

// Returns the first text answer, or null if no model answered.
const generateText = async ({ systemPrompt, contents, temperature = 0.2, maxOutputTokens = 1000, timeoutMs = 25000 }) => {
  if (!geminiConfigured()) return null;
  for (const model of [...new Set(modelsToTry())]) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
          body: JSON.stringify({
            ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
            contents,
            generationConfig: { temperature, maxOutputTokens },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        }
      );
      const data = await response.json().catch(() => ({}));
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
      if (response.ok && text) return text;
      console.warn(`[Gemini ${model}]: ${data.error?.message || response.status}`);
    } catch (err) {
      console.warn(`[Gemini ${model}]: ${err.message}`);
    }
  }
  return null;
};

module.exports = { geminiConfigured, generateText };
