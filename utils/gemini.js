const { gemini } = require('../config.js');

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
    });
    return response.text || 'no more A.I.....';
};
