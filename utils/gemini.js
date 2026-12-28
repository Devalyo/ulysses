const { gemini } = require('../config.js');

const TIMEOUT = 20_000; // an overloaded model can otherwise hang for minutes

let ai;

module.exports.isEnabled = () => Boolean(gemini.apiKey);

module.exports.getAIresponse = async (prompt) => {
    if (!ai) {
        const { GoogleGenAI } = require('@google/genai');
        ai = new GoogleGenAI({ apiKey: gemini.apiKey });
    }
    const response = await ai.models.generateContent({
        model: gemini.model,
        contents: gemini.prompt + prompt,
        config: { abortSignal: AbortSignal.timeout(TIMEOUT) },
    });
    return response.text || 'no more A.I.....';
};
